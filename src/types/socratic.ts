export type SubskillId =
  | 'filtering_nulls'
  | 'joins'
  | 'grouping'
  | 'subqueries'
  | 'windows'
  | 'execution_order'

export type QuestionKind = 'explain' | 'sql_write' | 'predict' | 'find_flaw'

export type VisualizerMode =
  | 'join_pipeline'
  | 'null_matrix'
  | 'group_window'
  | 'execution_order'
  | 'index_scan'
  | 'schema_tables'

export type WorkspaceTab = 'home' | 'learn' | 'skill_map' | 'visualizer'

export interface SubskillMeta {
  id: SubskillId
  title: string
  shortTitle: string
  summary: string
  prerequisites: SubskillId[]
  visualizerMode: VisualizerMode
  graphPosition: { x: number; y: number }
}

export interface RubricAtom {
  id: string
  label: string
  reference: string
  /** Keywords/phrases that reinforce semantic detection on CPU/instant mode */
  cues: string[]
  /** Optional negative cues: if present alongside, this atom is NOT satisfied */
  antiCues?: string[]
  required?: boolean
}

export interface MisconceptionRule {
  id: string
  label: string
  reference: string
  cues: string[]
  /** Optional SQL execution diff signature that directly triggers this misconception */
  diffSignature?: ExecutionDiffSignature
  probeAttempt1: string
  probeAttempt2: string
}

export interface DevilsAdvocateChallenge {
  pushback: string
  options: {
    id: string
    label: string
    isCorrectDefense: boolean
    feedback: string
  }[]
}

export interface DisambiguationOption {
  id: string
  label: string
  mapsTo: 'correct' | 'vague' | string // misconception id
}

export interface PredictOption {
  id: string
  label: string
  detail?: string
  isCorrect: boolean
  misconceptionId?: string
}

export interface FlawLine {
  lineNumber: number
  code: string
  isBuggy?: boolean
  feedbackIfClicked?: string
}

export interface QuestionCard {
  id: string
  subskill: SubskillId
  levelTarget: 1 | 2 | 3 | 4 | 5
  kind: QuestionKind
  isDiagnostic?: boolean
  isRetestOf?: string
  isCapstone?: boolean
  title: string
  prompt: string
  codeSnippet?: string
  starterSql?: string
  expectedSql?: string
  orderMatters?: boolean
  /** Mobile tap-to-build SQL fragments for sql_write questions */
  sqlChips?: string[]
  /** Predict options for predict questions */
  predictOptions?: PredictOption[]
  /** Code lines for find_flaw questions */
  flawLines?: FlawLine[]
  /** Rubric atoms for open-ended explain grading */
  rubricAtoms: RubricAtom[]
  /** Minimum rubric atoms needed to pass an explain question */
  minRubricMatches?: number
  misconceptions: MisconceptionRule[]
  vagueProbe: string
  genericProbeAttempt1: string
  genericProbeAttempt2: string
  directExplanation: string
  devilsAdvocate?: DevilsAdvocateChallenge
  disambiguationOptions?: DisambiguationOption[]
  visualizerMode: VisualizerMode
  visualizerPreset?: string
}

export type ExecutionDiffSignature =
  | 'exact_match'
  | 'syntax_error'
  | 'empty_result'
  | 'null_not_in_trap'
  | 'dropped_unmatched_left'
  | 'row_fanout'
  | 'where_aggregate_error'
  | 'wrong_columns'
  | 'wrong_order'
  | 'missing_rows'
  | 'extra_rows'
  | 'value_mismatch'

export interface QueryResult {
  columns: string[]
  rows: (string | number | null)[][]
  rowCount: number
  executionMs: number
  error?: string
}

export interface ExecutionDiffResult {
  isMatch: boolean
  signature: ExecutionDiffSignature
  userResult: QueryResult
  expectedResult: QueryResult
  missingSample?: Record<string, string | number | null>
  extraSample?: Record<string, string | number | null>
  summary: string
}

export type GradeVerdict = 'correct' | 'partial' | 'vague' | 'wrong' | 'low_confidence'

export interface SemanticGradeResult {
  verdict: GradeVerdict
  matchedRubricIds: string[]
  missingRubricIds: string[]
  matchedMisconceptionId: string | null
  confidence: number
  specificityScore: number
  latencyMs: number
  engine: 'custom-onnx' | 'instant-hybrid'
  modelMeta?: string
  atomScores: {
    id: string
    label: string
    score: number
    contradiction?: number
    matched: boolean
  }[]
}

export interface DialogueMessage {
  id: string
  role: 'tutor' | 'student' | 'system'
  text: string
  code?: string
  tag?: 'diagnostic' | 'probe' | 'devils_advocate' | 'explanation' | 'review' | 'mastery'
  grade?: SemanticGradeResult
  executionDiff?: ExecutionDiffResult
  timestamp: number
}

export interface SubskillProgress {
  level: number // 0 to 5
  independentChecksAtLevel: number
  hasUnpromptedRecallAtLevel: boolean
  completedQuestionIds: string[]
  misconceptionsSeen: string[]
  lastPracticedTurn: number
}

export type SessionPhase = 'diagnostic' | 'learning' | 'final_assessment' | 'mastered'

export interface SocraticSessionState {
  phase: SessionPhase
  targetLevel: 4 | 5
  difficulty: 'standard' | 'harder' | 'easier'
  diagnosticIndex: number
  diagnosticAnswers: { questionId: string; subskill: SubskillId; correct: boolean }[]
  skillMap: Record<SubskillId, SubskillProgress>
  activeSubskill: SubskillId
  currentQuestionId: string
  attemptCount: number
  usedAssistOnCurrent: boolean
  awaitingDevilsAdvocate: boolean
  awaitingDisambiguation: boolean
  isSpacedReviewTurn: boolean
  pendingRetestQueue: { subskill: SubskillId; questionId: string }[]
  finalAssessmentQueue: string[]
  finalAssessmentIndex: number
  finalAssessmentPassedCount: number
  turnCount: number
  streakDays: number
  lastActiveDate: string
  totalSolved: number
  lastLevelUpNotice: string | null
  messages: DialogueMessage[]
}

export type SemanticEngineStatus = 'idle' | 'loading' | 'ready' | 'fallback'
