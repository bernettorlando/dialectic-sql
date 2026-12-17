import type {
  QuestionCard,
  SemanticEngineStatus,
  SemanticGradeResult,
} from '../types/socratic'

type StatusListener = (
  status: SemanticEngineStatus,
  progress: number,
  modelMeta?: string,
) => void

interface NeuralPairScore {
  entailment: number
  contradiction: number
  specificity: number
}

class LocalSemanticGrader {
  private worker: Worker | null = null
  private status: SemanticEngineStatus = 'idle'
  private progress = 0
  private modelMeta = ''
  private listeners = new Set<StatusListener>()
  private pending = new Map<
    string,
    {
      resolve: (val: {
        results: Record<string, NeuralPairScore>
        latencyMs: number
        modelMeta?: string
      }) => void
      reject: (err: Error) => void
    }
  >()

  subscribe(listener: StatusListener): () => void {
    this.listeners.add(listener)
    listener(this.status, this.progress, this.modelMeta)
    return () => {
      this.listeners.delete(listener)
    }
  }

  getStatus(): { status: SemanticEngineStatus; progress: number; modelMeta: string } {
    return {
      status: this.status,
      progress: this.progress,
      modelMeta: this.modelMeta,
    }
  }

  private notify(status: SemanticEngineStatus, progress: number, modelMeta?: string) {
    this.status = status
    this.progress = progress
    if (modelMeta) this.modelMeta = modelMeta
    this.listeners.forEach((fn) => fn(status, progress, this.modelMeta))
  }

  warmup() {
    if (this.status === 'loading' || this.status === 'ready') return
    if (typeof Worker === 'undefined') {
      this.notify('fallback', 0)
      return
    }
    try {
      if (!this.worker) {
        this.worker = new Worker(new URL('./semanticWorker.ts', import.meta.url), {
          type: 'module',
        })
        this.worker.onmessage = (event: MessageEvent) => {
          const msg = event.data
          if (!msg) return
          if (msg.type === 'status') {
            this.notify(msg.status, msg.progress ?? this.progress, msg.modelMeta)
          } else if (msg.type === 'score_result') {
            const req = this.pending.get(msg.requestId)
            if (req) {
              this.pending.delete(msg.requestId)
              req.resolve({
                results: msg.results,
                latencyMs: msg.latencyMs,
                modelMeta: msg.modelMeta,
              })
            }
          } else if (msg.type === 'score_error') {
            const req = this.pending.get(msg.requestId)
            if (req) {
              this.pending.delete(msg.requestId)
              req.reject(new Error(msg.error || 'Worker score error'))
            }
          }
        }
        this.worker.onerror = () => {
          this.notify('fallback', 0)
        }
      }
      this.notify('loading', 10)
      this.worker.postMessage({ type: 'warmup' })
    } catch {
      this.notify('fallback', 0)
    }
  }

  private async runCustomOnnx(
    studentText: string,
    targets: { id: string; text: string }[],
  ): Promise<{
    results: Record<string, NeuralPairScore>
    latencyMs: number
    modelMeta?: string
  } | null> {
    if (!this.worker || this.status !== 'ready' || targets.length === 0) return null
    const requestId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        this.pending.delete(requestId)
        resolve(null)
      }, 2500)
      this.pending.set(requestId, {
        resolve: (res) => {
          clearTimeout(timeout)
          resolve(res)
        },
        reject: () => {
          clearTimeout(timeout)
          resolve(null)
        },
      })
      this.worker?.postMessage({
        type: 'score',
        requestId,
        studentText,
        targets,
      })
    })
  }

  async gradeExplanation(
    studentText: string,
    card: QuestionCard,
  ): Promise<SemanticGradeResult> {
    const start = performance.now()
    const normalized = normalizeText(studentText)
    const words = normalized.split(/\s+/).filter(Boolean)

    const lexicalSpecificity = computeSpecificity(normalized, words)

    const targets: { id: string; text: string }[] = [
      ...card.rubricAtoms.map((a) => ({ id: `R:${a.id}`, text: a.reference })),
      ...card.misconceptions.map((m) => ({ id: `M:${m.id}`, text: m.reference })),
    ]

    const onnx = await this.runCustomOnnx(studentText, targets)
    const engine: 'custom-onnx' | 'instant-hybrid' = onnx
      ? 'custom-onnx'
      : 'instant-hybrid'

    // Combine neural specificity with structural mechanism density
    const neuralSpecificity = onnx
      ? Object.values(onnx.results).reduce((s, r) => s + r.specificity, 0) /
        Math.max(1, Object.values(onnx.results).length)
      : lexicalSpecificity

    const specificityScore = Number(
      (onnx
        ? neuralSpecificity * 0.65 + lexicalSpecificity * 0.35
        : lexicalSpecificity
      ).toFixed(2),
    )

    const isClearlyVague =
      words.length <= 3 ||
      (specificityScore < 0.34 && lexicalSpecificity < 0.35)

    // Score each misconception
    let bestMisconception: { id: string; score: number } | null = null
    for (const m of card.misconceptions) {
      const cueScore = computeCueScore(normalized, m.cues, true)
      const nPair = onnx?.results[`M:${m.id}`]
      const neuralEnt = nPair ? nPair.entailment : 0
      const combined = onnx
        ? cueScore > 0
          ? Math.min(1, cueScore * 0.65 + neuralEnt * 0.45)
          : neuralEnt * 0.78
        : cueScore

      if (!bestMisconception || combined > bestMisconception.score) {
        bestMisconception = { id: m.id, score: combined }
      }
    }

    // Score each rubric atom using our custom Cross-Encoder's (entailment, contradiction) + guards!
    let maxContradiction = 0
    const atomScores = card.rubricAtoms.map((atom) => {
      const cueScore = computeCueScore(normalized, atom.cues, false)
      const hasAntiCue = atom.antiCues
        ? hasExactPhraseMatch(normalized, atom.antiCues)
        : false
      const nPair = onnx?.results[`R:${atom.id}`]
      const neuralEnt = nPair ? nPair.entailment : 0
      const neuralCon = nPair ? nPair.contradiction : 0

      if (neuralCon > maxContradiction) {
        maxContradiction = neuralCon
      }

      let combined = onnx
        ? cueScore > 0
          ? Math.min(1, neuralEnt * 0.62 + cueScore * 0.5)
          : neuralEnt * 0.95
        : cueScore

      // Direct neural contradiction or exact-phrase directional inversion heavily penalizes entailment!
      if (hasAntiCue || neuralCon >= 0.62) {
        combined *= 0.2
      }

      const threshold = onnx ? 0.52 : 0.42
      return {
        id: atom.id,
        label: atom.label,
        score: Number(combined.toFixed(2)),
        contradiction: onnx ? Number(neuralCon.toFixed(2)) : undefined,
        matched: combined >= threshold,
      }
    })

    const matchedRubricIds = atomScores.filter((a) => a.matched).map((a) => a.id)
    const missingRubricIds = atomScores.filter((a) => !a.matched).map((a) => a.id)
    const minRequired = card.minRubricMatches ?? Math.max(1, card.rubricAtoms.length - 1)
    const requiredAtomsSatisfied = card.rubricAtoms
      .filter((a) => a.required)
      .every((a) => matchedRubricIds.includes(a.id))

    const avgRubricScore =
      atomScores.length > 0
        ? atomScores.reduce((acc, a) => acc + a.score, 0) / atomScores.length
        : 0

    const misconceptionThreshold = onnx ? 0.56 : 0.48
    const hasStrongMisconception =
      (bestMisconception !== null &&
        bestMisconception.score >= misconceptionThreshold &&
        matchedRubricIds.length < minRequired) ||
      (maxContradiction >= 0.65 && matchedRubricIds.length < minRequired)

    const latencyMs = onnx
      ? onnx.latencyMs
      : Math.max(1, Math.round(performance.now() - start))

    if (hasStrongMisconception) {
      return {
        verdict: 'wrong',
        matchedRubricIds,
        missingRubricIds,
        matchedMisconceptionId: bestMisconception?.id ?? null,
        confidence: Number(
          Math.max(bestMisconception?.score ?? 0, maxContradiction).toFixed(2),
        ),
        specificityScore,
        latencyMs,
        engine,
        modelMeta: onnx?.modelMeta,
        atomScores,
      }
    }

    if (matchedRubricIds.length >= minRequired && requiredAtomsSatisfied && !isClearlyVague) {
      return {
        verdict: 'correct',
        matchedRubricIds,
        missingRubricIds,
        matchedMisconceptionId: null,
        confidence: Number(Math.min(0.98, Math.max(0.74, avgRubricScore + 0.14)).toFixed(2)),
        specificityScore,
        latencyMs,
        engine,
        modelMeta: onnx?.modelMeta,
        atomScores,
      }
    }

    if (isClearlyVague && matchedRubricIds.length === 0) {
      return {
        verdict: 'vague',
        matchedRubricIds,
        missingRubricIds,
        matchedMisconceptionId: null,
        confidence: Number((1 - specificityScore).toFixed(2)),
        specificityScore,
        latencyMs,
        engine,
        modelMeta: onnx?.modelMeta,
        atomScores,
      }
    }

    if (matchedRubricIds.length > 0) {
      return {
        verdict: 'partial',
        matchedRubricIds,
        missingRubricIds,
        matchedMisconceptionId:
          bestMisconception && bestMisconception.score >= 0.45
            ? bestMisconception.id
            : null,
        confidence: Number(Math.max(0.6, avgRubricScore).toFixed(2)),
        specificityScore,
        latencyMs,
        engine,
        modelMeta: onnx?.modelMeta,
        atomScores,
      }
    }

    const maxSignal = Math.max(avgRubricScore, bestMisconception?.score ?? 0)
    if (maxSignal < 0.36 && words.length >= 4 && card.disambiguationOptions?.length) {
      return {
        verdict: 'low_confidence',
        matchedRubricIds,
        missingRubricIds,
        matchedMisconceptionId: null,
        confidence: Number(maxSignal.toFixed(2)),
        specificityScore,
        latencyMs,
        engine,
        modelMeta: onnx?.modelMeta,
        atomScores,
      }
    }

    return {
      verdict: words.length <= 5 ? 'vague' : 'wrong',
      matchedRubricIds,
      missingRubricIds,
      matchedMisconceptionId: bestMisconception?.id ?? null,
      confidence: Number(Math.max(0.45, maxSignal).toFixed(2)),
      specificityScore,
      latencyMs,
      engine,
      modelMeta: onnx?.modelMeta,
      atomScores,
    }
  }
}

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/['"`]/g, '')
    .replace(/[^a-z0-9_!=<>+*()\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function hasExactPhraseMatch(normalized: string, phrases: string[]): boolean {
  for (const phrase of phrases) {
    const clean = normalizeText(phrase)
    if (clean && normalized.includes(clean)) {
      return true
    }
  }
  return false
}

function computeCueScore(
  normalized: string,
  cues: string[],
  strictPhrase = false,
): number {
  if (cues.length === 0) return 0
  let hits = 0
  let bestSingle = 0
  for (const cue of cues) {
    const cleanCue = normalizeText(cue)
    if (!cleanCue) continue
    if (normalized.includes(cleanCue)) {
      hits += 1
      bestSingle = Math.max(bestSingle, cleanCue.includes(' ') ? 0.88 : 0.68)
    } else if (!strictPhrase) {
      const cueTokens = cleanCue.split(' ').filter((t) => t.length > 2)
      if (cueTokens.length >= 2) {
        const matchedTokens = cueTokens.filter((t) => normalized.includes(t)).length
        const ratio = matchedTokens / cueTokens.length
        if (ratio >= 0.85) {
          hits += 0.65
          bestSingle = Math.max(bestSingle, 0.58)
        }
      }
    }
  }
  const density = Math.min(1, hits / Math.min(2, cues.length))
  return Math.max(bestSingle, density)
}

function computeSpecificity(normalized: string, words: string[]): number {
  const sqlMechanisms = [
    'null',
    'unknown',
    'where',
    'having',
    'join',
    'left',
    'inner',
    'on',
    'group',
    'partition',
    'over',
    'rank',
    'row_number',
    'dense_rank',
    'count',
    'sum',
    'exists',
    'not in',
    'subquery',
    'index',
    'btree',
    'b-tree',
    'sargable',
    'scan',
    'before',
    'after',
    'baad',
    'pehle',
    'hata',
    'rakhta',
    'apram',
    'appuram',
    'piragu',
    'munnadi',
    'vachukum',
    'poyidum',
    'kammiaakum',
    'duplicate',
    'fan',
    'collapse',
    'preserve',
    'aggregate',
    'empty',
    'zero',
    'false',
    'true',
    'row',
    'column',
    'match',
    'unmatched',
    'tie',
  ]
  const mechHits = sqlMechanisms.filter((term) => normalized.includes(term)).length
  const lengthFactor = Math.min(1, words.length / 12)
  const mechFactor = Math.min(1, mechHits / 3)
  return Number((lengthFactor * 0.4 + mechFactor * 0.6).toFixed(2))
}

export const semanticGrader = new LocalSemanticGrader()
