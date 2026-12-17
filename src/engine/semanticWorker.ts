import * as ort from 'onnxruntime-web/wasm'

// Bundled WASM loader + local WASM binary (100% offline, zero CDN, zero Vite dev .mjs conflict)
ort.env.wasm.numThreads = 1
ort.env.wasm.wasmPaths = {
  wasm: '/ort/ort-wasm-simd-threaded.wasm',
}

interface VocabMeta {
  model_name: string
  params: number
  max_len: number
  char_buckets: number
  onnx_size_kb: number
  avg_turn_cpu_ms: number
  compounds: [string, string][]
  vocab: Record<string, number>
}

interface LoadedEngine {
  session: ort.InferenceSession
  meta: VocabMeta
}

let enginePromise: Promise<LoadedEngine> | null = null

const PAD_ID = 0
const UNK_ID = 1

function normalizeAndTokenize(
  text: string,
  compounds: [string, string][],
): string[] {
  let t = text.toLowerCase().trim()
  for (const [src, dst] of compounds) {
    t = t.split(src).join(` ${dst} `)
  }
  t = t.replace(/[^a-z0-9_=<>+*()\s]/g, ' ')
  t = t.replace(/\s+/g, ' ').trim()
  return t ? t.split(' ') : []
}

function charTrigramBucket(token: string, charBuckets: number): number {
  const padded = `<${token}>`
  if (padded.length < 3) {
    let h = 2166136261 >>> 0
    for (let i = 0; i < padded.length; i++) {
      h = Math.imul((h ^ padded.charCodeAt(i)) >>> 0, 16777619) >>> 0
    }
    return (h % (charBuckets - 1)) + 1
  }
  let acc = 0
  for (let i = 0; i < padded.length - 2; i++) {
    let h = 2166136261 >>> 0
    for (let j = 0; j < 3; j++) {
      h = Math.imul((h ^ padded.charCodeAt(i + j)) >>> 0, 16777619) >>> 0
    }
    acc = (acc ^ h) >>> 0
  }
  return (acc % (charBuckets - 1)) + 1
}

function encodePair(
  reference: string,
  student: string,
  meta: VocabMeta,
): {
  tokenIds: number[]
  charIds: number[]
  segmentIds: number[]
  attnMask: number[]
} {
  const refToks = normalizeAndTokenize(reference, meta.compounds).slice(0, 44)
  const stuToks = normalizeAndTokenize(student, meta.compounds).slice(0, 48)
  const tokens = ['<CLS>', ...refToks, '<SEP>', ...stuToks, '<SEP>']

  const maxLen = meta.max_len
  const tokenIds: number[] = []
  const charIds: number[] = []
  const segmentIds: number[] = []
  const attnMask: number[] = []

  const refSegLen = 1 + refToks.length + 1

  for (let i = 0; i < maxLen; i++) {
    if (i < tokens.length) {
      const tok = tokens[i]
      tokenIds.push(meta.vocab[tok] ?? UNK_ID)
      charIds.push(
        tok === '<PAD>' || tok === '<CLS>' || tok === '<SEP>'
          ? 0
          : charTrigramBucket(tok, meta.char_buckets),
      )
      segmentIds.push(i < refSegLen ? 0 : 1)
      attnMask.push(1)
    } else {
      tokenIds.push(PAD_ID)
      charIds.push(0)
      segmentIds.push(0)
      attnMask.push(0)
    }
  }

  return { tokenIds, charIds, segmentIds, attnMask }
}

async function getEngine(): Promise<LoadedEngine> {
  if (!enginePromise) {
    self.postMessage({ type: 'status', status: 'loading', progress: 15 })
    enginePromise = (async () => {
      const [vocabResp, modelResp] = await Promise.all([
        fetch('/models/socratic-sql-vocab.json'),
        fetch('/models/socratic-sql-grader.onnx'),
      ])
      if (!vocabResp.ok || !modelResp.ok) {
        throw new Error('Failed to fetch local ONNX model artifacts')
      }
      self.postMessage({ type: 'status', status: 'loading', progress: 65 })
      const meta = (await vocabResp.json()) as VocabMeta
      const modelBuf = await modelResp.arrayBuffer()
      const session = await ort.InferenceSession.create(modelBuf, {
        executionProviders: ['wasm'],
      })
      self.postMessage({
        type: 'status',
        status: 'ready',
        progress: 100,
        modelMeta: `${meta.model_name} (${Math.round(meta.onnx_size_kb)} KB INT8 CPU)`,
      })
      return { session, meta }
    })().catch((err) => {
      enginePromise = null
      self.postMessage({
        type: 'status',
        status: 'fallback',
        error: err instanceof Error ? err.message : String(err),
      })
      throw err
    })
  }
  return enginePromise
}

self.onmessage = async (event: MessageEvent) => {
  const data = event.data
  if (!data || !data.type) return

  if (data.type === 'warmup') {
    try {
      await getEngine()
    } catch {
      // Status already notified
    }
    return
  }

  if (data.type === 'score') {
    const { requestId, studentText, targets } = data as {
      requestId: string
      studentText: string
      targets: { id: string; text: string }[]
    }

    const start = performance.now()
    try {
      const { session, meta } = await getEngine()
      const batch = targets.length
      const maxLen = meta.max_len

      const flatTok = new BigInt64Array(batch * maxLen)
      const flatChar = new BigInt64Array(batch * maxLen)
      const flatSeg = new BigInt64Array(batch * maxLen)
      const flatMask = new Float32Array(batch * maxLen)

      targets.forEach((t, bIdx) => {
        const enc = encodePair(t.text, studentText, meta)
        const offset = bIdx * maxLen
        for (let i = 0; i < maxLen; i++) {
          flatTok[offset + i] = BigInt(enc.tokenIds[i])
          flatChar[offset + i] = BigInt(enc.charIds[i])
          flatSeg[offset + i] = BigInt(enc.segmentIds[i])
          flatMask[offset + i] = enc.attnMask[i]
        }
      })

      const feeds: Record<string, ort.Tensor> = {
        token_ids: new ort.Tensor('int64', flatTok, [batch, maxLen]),
        char_ids: new ort.Tensor('int64', flatChar, [batch, maxLen]),
        segment_ids: new ort.Tensor('int64', flatSeg, [batch, maxLen]),
        attn_mask: new ort.Tensor('float32', flatMask, [batch, maxLen]),
      }

      const out = await session.run(feeds)
      const scoresData = out.scores.data as Float32Array

      const results: Record<
        string,
        { entailment: number; contradiction: number; specificity: number }
      > = {}

      targets.forEach((t, bIdx) => {
        results[t.id] = {
          entailment: Number(scoresData[bIdx * 3].toFixed(3)),
          contradiction: Number(scoresData[bIdx * 3 + 1].toFixed(3)),
          specificity: Number(scoresData[bIdx * 3 + 2].toFixed(3)),
        }
      })

      const latencyMs = Math.max(1, Math.round(performance.now() - start))
      self.postMessage({
        type: 'score_result',
        requestId,
        results,
        latencyMs,
        modelMeta: `${meta.model_name} (${Math.round(meta.onnx_size_kb)} KB INT8 CPU)`,
      })
    } catch (err) {
      self.postMessage({
        type: 'score_error',
        requestId,
        error: err instanceof Error ? err.message : String(err),
      })
    }
  }
}
