"""
Train, benchmark, and export DialecticSqlCrossEncoder v2 to quantized INT8 ONNX
for zero-GPU, <1MB CPU-WASM browser execution.

Architecture v2:
  - Compact dual embedding: SQL-compound token IDs + FNV character-trigram hash IDs
  - 2-layer Pre-LN Cross-Attention Transformer (d_model=96, 4 heads, d_ff=192, dropout=0.22)
  - Explicit Cross-Segment Token Alignment Pooling (ref-to-student soft alignment)
    concatenated with [h_cls, h_ref, h_stu, |h_ref - h_stu|, h_ref * h_stu]
  - Label-smoothed multi-task BCE for [entailment, contradiction, specificity]
"""

from __future__ import annotations

import json
import math
import re
import time
from collections import Counter
from pathlib import Path
from typing import Dict, List, Tuple

import numpy as np
import onnx
import onnxruntime as ort
from onnxruntime.quantization import QuantType, quantize_dynamic
import torch
import torch.nn as nn
from torch.utils.data import DataLoader, Dataset

from dataset_generator import build_datasets

MAX_LEN = 96
VOCAB_SIZE = 1536
CHAR_BUCKETS = 1024
D_MODEL = 96
N_HEADS = 4
N_LAYERS = 2
D_FF = 192

PAD_ID = 0
UNK_ID = 1
CLS_ID = 2
SEP_ID = 3

SQL_COMPOUNDS = [
    ("not exists", "not_exists"),
    ("not in", "not_in"),
    ("is null", "is_null"),
    ("is not null", "is_not_null"),
    ("left join", "left_join"),
    ("inner join", "inner_join"),
    ("group by", "group_by"),
    ("order by", "order_by"),
    ("partition by", "partition_by"),
    ("count(*)", "count_star"),
    ("count(1)", "count_one"),
    ("dense_rank", "dense_rank"),
    ("row_number", "row_number"),
    ("full table scan", "full_table_scan"),
    ("full scan", "full_table_scan"),
    ("b-tree", "btree"),
    ("three-valued", "three_valued"),
    ("three valued", "three_valued"),
    ("3 valued", "three_valued"),
    ("!=", "neq"),
    ("<>", "neq"),
    ("<=", "lte"),
    (">=", "gte"),
]


def normalize_and_tokenize(text: str) -> List[str]:
    t = text.lower().strip()
    for src, dst in SQL_COMPOUNDS:
        t = t.replace(src, f" {dst} ")
    t = re.sub(r"[^a-z0-9_=<>+*()\s]", " ", t)
    t = re.sub(r"\s+", " ", t).strip()
    return t.split(" ") if t else []


def char_trigram_bucket(token: str) -> int:
    padded = f"<{token}>"
    if len(padded) < 3:
        h = 2166136261
        for ch in padded:
            h = ((h ^ ord(ch)) * 16777619) & 0xFFFFFFFF
        return (h % (CHAR_BUCKETS - 1)) + 1
    acc = 0
    for i in range(len(padded) - 2):
        tri = padded[i : i + 3]
        h = 2166136261
        for ch in tri:
            h = ((h ^ ord(ch)) * 16777619) & 0xFFFFFFFF
        acc ^= h
    return (acc % (CHAR_BUCKETS - 1)) + 1


def build_vocab(train_rows: List[dict]) -> Dict[str, int]:
    counter: Counter = Counter()
    for row in train_rows:
        counter.update(normalize_and_tokenize(row["reference"]))
        counter.update(normalize_and_tokenize(row["student"]))
    vocab: Dict[str, int] = {
        "<PAD>": PAD_ID,
        "<UNK>": UNK_ID,
        "<CLS>": CLS_ID,
        "<SEP>": SEP_ID,
    }
    for tok, _ in counter.most_common(VOCAB_SIZE - len(vocab)):
        if tok not in vocab:
            vocab[tok] = len(vocab)
    return vocab


def encode_pair(
    reference: str, student: str, vocab: Dict[str, int]
) -> Tuple[List[int], List[int], List[int], List[int]]:
    ref_toks = normalize_and_tokenize(reference)[:44]
    stu_toks = normalize_and_tokenize(student)[:48]

    tokens = ["<CLS>"] + ref_toks + ["<SEP>"] + stu_toks + ["<SEP>"]
    token_ids = [vocab.get(tok, UNK_ID) for tok in tokens]
    char_ids = [
        0 if tok in ("<PAD>", "<CLS>", "<SEP>") else char_trigram_bucket(tok)
        for tok in tokens
    ]
    segment_ids = [0] * (1 + len(ref_toks) + 1) + [1] * (len(stu_toks) + 1)
    attn_mask = [1] * len(token_ids)

    pad_len = MAX_LEN - len(token_ids)
    if pad_len > 0:
        token_ids += [PAD_ID] * pad_len
        char_ids += [0] * pad_len
        segment_ids += [0] * pad_len
        attn_mask += [0] * pad_len
    else:
        token_ids = token_ids[:MAX_LEN]
        char_ids = char_ids[:MAX_LEN]
        segment_ids = segment_ids[:MAX_LEN]
        attn_mask = attn_mask[:MAX_LEN]

    return token_ids, char_ids, segment_ids, attn_mask


class SocraticPairDataset(Dataset):
    def __init__(self, rows: List[dict], vocab: Dict[str, int]):
        self.samples = []
        for row in rows:
            t_ids, c_ids, s_ids, mask = encode_pair(
                row["reference"], row["student"], vocab
            )
            labels = [
                float(row["entailment"]),
                float(row["contradiction"]),
                float(row["specificity"]),
            ]
            self.samples.append((t_ids, c_ids, s_ids, mask, labels))

    def __len__(self) -> int:
        return len(self.samples)

    def __getitem__(self, idx: int):
        t_ids, c_ids, s_ids, mask, labels = self.samples[idx]
        return (
            torch.tensor(t_ids, dtype=torch.long),
            torch.tensor(c_ids, dtype=torch.long),
            torch.tensor(s_ids, dtype=torch.long),
            torch.tensor(mask, dtype=torch.float32),
            torch.tensor(labels, dtype=torch.float32),
        )


class DialecticBlock(nn.Module):
    def __init__(self, d_model: int, n_heads: int, d_ff: int, dropout: float = 0.22):
        super().__init__()
        self.d_model = d_model
        self.n_heads = n_heads
        self.head_dim = d_model // n_heads
        self.norm1 = nn.LayerNorm(d_model)
        self.qkv = nn.Linear(d_model, d_model * 3)
        self.proj = nn.Linear(d_model, d_model)
        self.drop = nn.Dropout(dropout)
        self.norm2 = nn.LayerNorm(d_model)
        self.ffn = nn.Sequential(
            nn.Linear(d_model, d_ff),
            nn.GELU(),
            nn.Dropout(dropout),
            nn.Linear(d_ff, d_model),
            nn.Dropout(dropout),
        )

    def forward(self, x: torch.Tensor, attn_mask: torch.Tensor) -> torch.Tensor:
        B, T, C = x.shape
        h = self.norm1(x)
        qkv = self.qkv(h).view(B, T, 3, self.n_heads, self.head_dim)
        q = qkv[:, :, 0].transpose(1, 2)
        k = qkv[:, :, 1].transpose(1, 2)
        v = qkv[:, :, 2].transpose(1, 2)

        scale = 1.0 / math.sqrt(self.head_dim)
        scores = torch.matmul(q, k.transpose(-2, -1)) * scale
        key_mask = (1.0 - attn_mask).unsqueeze(1).unsqueeze(2) * -1e4
        scores = scores + key_mask
        weights = torch.softmax(scores, dim=-1)
        weights = self.drop(weights)
        out = torch.matmul(weights, v).transpose(1, 2).contiguous().view(B, T, C)
        x = x + self.drop(self.proj(out))
        x = x + self.ffn(self.norm2(x))
        return x


class DialecticSqlCrossEncoder(nn.Module):
    def __init__(self, vocab_size: int):
        super().__init__()
        self.tok_emb = nn.Embedding(vocab_size, D_MODEL, padding_idx=PAD_ID)
        self.char_emb = nn.Embedding(CHAR_BUCKETS, D_MODEL, padding_idx=0)
        self.seg_emb = nn.Embedding(2, D_MODEL)
        self.pos_emb = nn.Embedding(MAX_LEN, D_MODEL)
        self.emb_norm = nn.LayerNorm(D_MODEL)
        self.emb_drop = nn.Dropout(0.22)

        self.blocks = nn.ModuleList(
            [DialecticBlock(D_MODEL, N_HEADS, D_FF, dropout=0.22) for _ in range(N_LAYERS)]
        )
        self.final_norm = nn.LayerNorm(D_MODEL)

        # Explicit cross-token alignment features + segment interactions
        self.classifier = nn.Sequential(
            nn.Linear(D_MODEL * 6, 128),
            nn.GELU(),
            nn.Dropout(0.22),
            nn.Linear(128, 3),
        )

    def forward(
        self,
        token_ids: torch.Tensor,
        char_ids: torch.Tensor,
        segment_ids: torch.Tensor,
        attn_mask: torch.Tensor,
    ) -> torch.Tensor:
        B, T = token_ids.shape
        pos = torch.arange(T, device=token_ids.device).unsqueeze(0).expand(B, T)
        x = (
            self.tok_emb(token_ids)
            + 0.3 * self.char_emb(char_ids)
            + self.seg_emb(segment_ids)
            + self.pos_emb(pos)
        )
        x = self.emb_drop(self.emb_norm(x))

        for blk in self.blocks:
            x = blk(x, attn_mask)
        x = self.final_norm(x)

        h_cls = x[:, 0, :]

        ref_w = attn_mask * (1.0 - segment_ids.float())
        stu_w = attn_mask * segment_ids.float()

        ref_mask = ref_w.unsqueeze(-1)
        stu_mask = stu_w.unsqueeze(-1)

        h_ref = (x * ref_mask).sum(dim=1) / torch.clamp(ref_mask.sum(dim=1), min=1.0)
        h_stu = (x * stu_mask).sum(dim=1) / torch.clamp(stu_mask.sum(dim=1), min=1.0)

        # Cross-segment soft token alignment (reference attending onto student tokens)
        sim = torch.matmul(x, x.transpose(-2, -1)) / math.sqrt(D_MODEL)
        stu_key_mask = (1.0 - stu_w).unsqueeze(1) * -1e4
        aligned_stu = torch.matmul(torch.softmax(sim + stu_key_mask, dim=-1), x)
        h_align = (aligned_stu * ref_mask).sum(dim=1) / torch.clamp(ref_mask.sum(dim=1), min=1.0)

        features = torch.cat(
            [h_cls, h_ref, h_stu, h_align, torch.abs(h_ref - h_stu), h_ref * h_stu],
            dim=-1,
        )
        logits = self.classifier(features)
        return torch.sigmoid(logits)


def evaluate(model: nn.Module, loader: DataLoader) -> Dict[str, float]:
    model.eval()
    all_preds = []
    all_labels = []
    with torch.no_grad():
        for t_ids, c_ids, s_ids, mask, labels in loader:
            probs = model(t_ids, c_ids, s_ids, mask)
            all_preds.append(probs.numpy())
            all_labels.append(labels.numpy())
    preds = np.concatenate(all_preds, axis=0)
    labels = np.concatenate(all_labels, axis=0)

    def binary_metrics(p: np.ndarray, y: np.ndarray):
        pred_bin = (p >= 0.5).astype(np.float32)
        acc = float((pred_bin == y).mean())
        tp = float(((pred_bin == 1) & (y == 1)).sum())
        fp = float(((pred_bin == 1) & (y == 0)).sum())
        fn = float(((pred_bin == 0) & (y == 1)).sum())
        prec = tp / max(1.0, tp + fp)
        rec = tp / max(1.0, tp + fn)
        f1 = 2 * prec * rec / max(1e-6, prec + rec)
        return acc, f1

    ent_acc, ent_f1 = binary_metrics(preds[:, 0], labels[:, 0])
    con_acc, con_f1 = binary_metrics(preds[:, 1], labels[:, 1])
    spe_acc, spe_f1 = binary_metrics(preds[:, 2], labels[:, 2])

    con_mask = labels[:, 1] == 1.0
    zero_leak_on_contradictions = (
        float((preds[con_mask, 0] < 0.5).mean()) if con_mask.any() else 1.0
    )

    return {
        "entailment_acc": round(ent_acc, 4),
        "entailment_f1": round(ent_f1, 4),
        "contradiction_acc": round(con_acc, 4),
        "contradiction_f1": round(con_f1, 4),
        "specificity_acc": round(spe_acc, 4),
        "specificity_f1": round(spe_f1, 4),
        "directional_reject_rate": round(zero_leak_on_contradictions, 4),
    }


def main():
    torch.manual_seed(42)
    np.random.seed(42)
    torch.set_num_threads(4)

    t0 = time.time()
    train_rows, val_rows = build_datasets(seed=42)
    vocab = build_vocab(train_rows)
    print(f"Dataset v2: {len(train_rows)} train | {len(val_rows)} held-out val | vocab={len(vocab)}")

    train_ds = SocraticPairDataset(train_rows, vocab)
    val_ds = SocraticPairDataset(val_rows, vocab)

    train_loader = DataLoader(train_ds, batch_size=96, shuffle=True)
    val_loader = DataLoader(val_ds, batch_size=128, shuffle=False)

    model = DialecticSqlCrossEncoder(vocab_size=len(vocab))
    n_params = sum(p.numel() for p in model.parameters())
    print(f"DialecticSqlCrossEncoder v2 parameters: {n_params:,}")

    optimizer = torch.optim.AdamW(model.parameters(), lr=2.8e-3, weight_decay=1.5e-2)
    epochs = 18
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=epochs)
    pos_weight = torch.tensor([2.6, 2.2, 1.0])

    best_score = -1.0
    best_state = None
    best_metrics = {}

    for epoch in range(1, epochs + 1):
        model.train()
        total_loss = 0.0
        for t_ids, c_ids, s_ids, mask, labels in train_loader:
            optimizer.zero_grad()
            probs = model(t_ids, c_ids, s_ids, mask)
            probs_clamped = torch.clamp(probs, 1e-6, 1.0 - 1e-6)
            bce = -(
                pos_weight * labels * torch.log(probs_clamped)
                + (1.0 - labels) * torch.log(1.0 - probs_clamped)
            )
            loss = bce.mean()
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            optimizer.step()
            total_loss += float(loss.item())
        scheduler.step()

        if epoch % 2 == 0 or epoch == epochs:
            metrics = evaluate(model, val_loader)
            combo = (
                0.45 * metrics["entailment_f1"]
                + 0.35 * metrics["contradiction_f1"]
                + 0.20 * metrics["specificity_f1"]
            )
            print(
                f"Epoch {epoch:02d}/{epochs} | loss={total_loss/len(train_loader):.4f} "
                f"| ent_F1={metrics['entailment_f1']:.3f} con_F1={metrics['contradiction_f1']:.3f} "
                f"| spe_F1={metrics['specificity_f1']:.3f} dir_reject={metrics['directional_reject_rate']:.3f}"
            )
            if combo > best_score:
                best_score = combo
                best_metrics = metrics
                best_state = {k: v.detach().clone() for k, v in model.state_dict().items()}

    assert best_state is not None
    model.load_state_dict(best_state)
    model.eval()

    out_dir = Path(__file__).parent.parent / "public" / "models"
    out_dir.mkdir(parents=True, exist_ok=True)
    fp32_path = Path(__file__).parent / "socratic-sql-grader-fp32.onnx"
    int8_path = out_dir / "socratic-sql-grader.onnx"

    dummy_t = torch.zeros((2, MAX_LEN), dtype=torch.long)
    dummy_c = torch.zeros((2, MAX_LEN), dtype=torch.long)
    dummy_s = torch.zeros((2, MAX_LEN), dtype=torch.long)
    dummy_m = torch.ones((2, MAX_LEN), dtype=torch.float32)

    torch.onnx.export(
        model,
        (dummy_t, dummy_c, dummy_s, dummy_m),
        str(fp32_path),
        input_names=["token_ids", "char_ids", "segment_ids", "attn_mask"],
        output_names=["scores"],
        dynamic_axes={
            "token_ids": {0: "batch"},
            "char_ids": {0: "batch"},
            "segment_ids": {0: "batch"},
            "attn_mask": {0: "batch"},
            "scores": {0: "batch"},
        },
        opset_version=17,
        dynamo=False,
    )

    quantize_dynamic(
        model_input=str(fp32_path),
        model_output=str(int8_path),
        weight_type=QuantType.QUInt8,
    )

    onnx.checker.check_model(onnx.load(str(int8_path)))
    sess = ort.InferenceSession(str(int8_path), providers=["CPUExecutionProvider"])

    val_t, val_c, val_s, val_m, val_y = [], [], [], [], []
    for row in val_rows:
        t_ids, c_ids, s_ids, mask = encode_pair(row["reference"], row["student"], vocab)
        val_t.append(t_ids)
        val_c.append(c_ids)
        val_s.append(s_ids)
        val_m.append(mask)
        val_y.append([row["entailment"], row["contradiction"], row["specificity"]])

    ort_out = sess.run(
        ["scores"],
        {
            "token_ids": np.array(val_t, dtype=np.int64),
            "char_ids": np.array(val_c, dtype=np.int64),
            "segment_ids": np.array(val_s, dtype=np.int64),
            "attn_mask": np.array(val_m, dtype=np.float32),
        },
    )[0]

    t_turn = time.perf_counter()
    for _ in range(30):
        sess.run(
            ["scores"],
            {
                "token_ids": np.array(val_t[:6], dtype=np.int64),
                "char_ids": np.array(val_c[:6], dtype=np.int64),
                "segment_ids": np.array(val_s[:6], dtype=np.int64),
                "attn_mask": np.array(val_m[:6], dtype=np.float32),
            },
        )
    turn_ms = ((time.perf_counter() - t_turn) * 1000.0) / 30.0

    val_y_np = np.array(val_y, dtype=np.float32)

    def f1_np(p, y):
        b = (p >= 0.5).astype(np.float32)
        tp = float(((b == 1) & (y == 1)).sum())
        fp = float(((b == 1) & (y == 0)).sum())
        fn = float(((b == 0) & (y == 1)).sum())
        prec = tp / max(1.0, tp + fp)
        rec = tp / max(1.0, tp + fn)
        return round(2 * prec * rec / max(1e-6, prec + rec), 4)

    ent_acc_q = float(((ort_out[:, 0] >= 0.5) == (val_y_np[:, 0] == 1)).mean())
    con_acc_q = float(((ort_out[:, 1] >= 0.5) == (val_y_np[:, 1] == 1)).mean())
    spe_acc_q = float(((ort_out[:, 2] >= 0.5) == (val_y_np[:, 2] == 1)).mean())
    ent_f1_q = f1_np(ort_out[:, 0], val_y_np[:, 0])
    con_f1_q = f1_np(ort_out[:, 1], val_y_np[:, 1])

    size_kb = int8_path.stat().st_size / 1024.0
    meta = {
        "model_name": "dialectic-sql-cross-encoder-v3-en-hi-ta",
        "params": n_params,
        "max_len": MAX_LEN,
        "char_buckets": CHAR_BUCKETS,
        "onnx_size_kb": round(size_kb, 1),
        "avg_turn_cpu_ms": round(turn_ms, 2),
        "val_metrics_fp32": best_metrics,
        "val_metrics_int8": {
            "entailment_acc": round(ent_acc_q, 4),
            "entailment_f1": ent_f1_q,
            "contradiction_acc": round(con_acc_q, 4),
            "contradiction_f1": con_f1_q,
            "specificity_acc": round(spe_acc_q, 4),
        },
        "compounds": SQL_COMPOUNDS,
        "vocab": vocab,
    }
    (out_dir / "socratic-sql-vocab.json").write_text(json.dumps(meta))
    print(f"\nExported INT8 ONNX model -> {int8_path} ({size_kb:.1f} KB)")
    print(
        f"INT8 Held-Out Val ({len(val_rows)} pairs | {turn_ms:.2f}ms/turn): "
        f"ent_acc={ent_acc_q:.3f} (F1={ent_f1_q:.3f}), con_acc={con_acc_q:.3f} (F1={con_f1_q:.3f}), spe_acc={spe_acc_q:.3f}"
    )

    probes = [
        (
            "English: Good LEFT+WHERE",
            "WHERE executes after the LEFT JOIN and evaluates NULL = paid to UNKNOWN, filtering out Kavya and effectively turning the LEFT JOIN into an INNER JOIN.",
            "LEFT JOIN keeps Kavya with o.status = NULL, then WHERE runs after the join and filters out NULL = paid because it evaluates to UNKNOWN",
        ),
        (
            "English: Wrong Direction",
            "WHERE executes after the LEFT JOIN and evaluates NULL = paid to UNKNOWN, filtering out Kavya and effectively turning the LEFT JOIN into an INNER JOIN.",
            "Because WHERE runs before the join so it removes customers early",
        ),
        (
            "Hinglish: Good LEFT+WHERE",
            "WHERE executes after the LEFT JOIN and evaluates NULL = paid to UNKNOWN, filtering out Kavya and effectively turning the LEFT JOIN into an INNER JOIN.",
            "where left join ke baad chalta hai aur null = paid fail hone se kavya drop ho jaati hai",
        ),
        (
            "Tanglish: Good LEFT+WHERE",
            "WHERE executes after the LEFT JOIN and evaluates NULL = paid to UNKNOWN, filtering out Kavya and effectively turning the LEFT JOIN into an INNER JOIN.",
            "left join apram kavya ku o.status null varum, where join ku apram run aagum so null = paid unknown aagi kavya drop aagum",
        ),
        (
            "Tanglish: Wrong (munnadi!)",
            "WHERE executes after the LEFT JOIN and evaluates NULL = paid to UNKNOWN, filtering out Kavya and effectively turning the LEFT JOIN into an INNER JOIN.",
            "where join ku munnadi run aagum so orders filter pannidum",
        ),
        (
            "Tanglish: Good GROUP vs Window",
            "GROUP BY collapses or reduces rows into a single summary row per department, whereas a window function keeps all original employee rows intact.",
            "group by rows ah collapse panni 1 row per dept aakum, ana window function ella 6 rows um preserve pannum",
        ),
        (
            "Tanglish: Vague (theriyala)",
            "WHERE executes after the LEFT JOIN and evaluates NULL = paid to UNKNOWN, filtering out Kavya and effectively turning the LEFT JOIN into an INNER JOIN.",
            "theriyala pa sql appadi thaan work aagum",
        ),
        (
            "English: Vague Bluff",
            "WHERE executes after the LEFT JOIN and evaluates NULL = paid to UNKNOWN, filtering out Kavya and effectively turning the LEFT JOIN into an INNER JOIN.",
            "because of how sql works internally",
        ),
    ]
    print("\n--- Live INT8 ONNX Sanity Probes (EN / Hinglish / Tanglish) ---")
    for label, ref, stu in probes:
        t_ids, c_ids, s_ids, mask = encode_pair(ref, stu, vocab)
        p = sess.run(
            ["scores"],
            {
                "token_ids": np.array([t_ids], dtype=np.int64),
                "char_ids": np.array([c_ids], dtype=np.int64),
                "segment_ids": np.array([s_ids], dtype=np.int64),
                "attn_mask": np.array([mask], dtype=np.float32),
            },
        )[0][0]
        print(f"  {label:32s} -> ent={p[0]:.2f}  con={p[1]:.2f}  spe={p[2]:.2f}")
    print(f"Total v3 training + export time: {time.time() - t0:.1f}s")


if __name__ == "__main__":
    main()
