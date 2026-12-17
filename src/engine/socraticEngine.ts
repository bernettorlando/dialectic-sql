import {
  ALL_QUESTIONS_BY_ID,
  CAPSTONE_QUESTION,
  DIAGNOSTIC_QUESTIONS,
  LEVEL_LABELS,
  QUESTION_BANK,
  SUBSKILL_MAP,
  SUBSKILLS,
} from '../data/curriculum'
import type {
  DialogueMessage,
  ExecutionDiffResult,
  QuestionCard,
  SemanticGradeResult,
  SocraticSessionState,
  SubskillId,
  SubskillProgress,
} from '../types/socratic'

const STORAGE_KEY = 'dialectic_sql_session_v1'

function makeMsg(
  role: DialogueMessage['role'],
  text: string,
  extra?: Partial<DialogueMessage>,
): DialogueMessage {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    role,
    text,
    timestamp: Date.now(),
    ...extra,
  }
}

export function createInitialSkillMap(): Record<SubskillId, SubskillProgress> {
  const map = {} as Record<SubskillId, SubskillProgress>
  for (const s of SUBSKILLS) {
    map[s.id] = {
      level: 0,
      independentChecksAtLevel: 0,
      hasUnpromptedRecallAtLevel: false,
      completedQuestionIds: [],
      misconceptionsSeen: [],
      lastPracticedTurn: 0,
    }
  }
  return map
}

export function getTodayKey(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function createInitialSession(): SocraticSessionState {
  const firstDiag = DIAGNOSTIC_QUESTIONS[0]
  return {
    phase: 'diagnostic',
    targetLevel: 4,
    difficulty: 'standard',
    diagnosticIndex: 0,
    diagnosticAnswers: [],
    skillMap: createInitialSkillMap(),
    activeSubskill: firstDiag.subskill,
    currentQuestionId: firstDiag.id,
    attemptCount: 0,
    usedAssistOnCurrent: false,
    awaitingDevilsAdvocate: false,
    awaitingDisambiguation: false,
    isSpacedReviewTurn: false,
    pendingRetestQueue: [],
    finalAssessmentQueue: [],
    finalAssessmentIndex: 0,
    finalAssessmentPassedCount: 0,
    turnCount: 0,
    streakDays: 1,
    lastActiveDate: getTodayKey(),
    totalSolved: 0,
    lastLevelUpNotice: null,
    messages: [
      makeMsg(
        'tutor',
        'Before we teach anything, I will ask 4 quick diagnostic questions (easy to hard), one at a time, to map what you already know and build your starting Skill Map. No hints yet.',
        { tag: 'diagnostic' },
      ),
    ],
  }
}

export function jumpToQuestion(
  state: SocraticSessionState,
  questionId: string,
): SocraticSessionState {
  const card = ALL_QUESTIONS_BY_ID[questionId]
  if (!card) return state
  return {
    ...state,
    phase: state.phase === 'diagnostic' ? 'learning' : state.phase,
    activeSubskill: card.subskill,
    currentQuestionId: card.id,
    attemptCount: 0,
    usedAssistOnCurrent: false,
    awaitingDevilsAdvocate: false,
    awaitingDisambiguation: false,
    isSpacedReviewTurn: false,
    lastLevelUpNotice: null,
    messages: [
      makeMsg(
        'system',
        `Loaded ${SUBSKILL_MAP[card.subskill].title}: ${card.title}.`,
      ),
    ],
  }
}

export function getOverallMasteryPercent(
  skillMap: Record<SubskillId, SubskillProgress>,
  targetLevel: 4 | 5 = 4,
): number {
  const totalPossible = SUBSKILLS.length * targetLevel
  const current = SUBSKILLS.reduce(
    (sum, s) => sum + Math.min(targetLevel, skillMap[s.id].level),
    0,
  )
  return Math.round((current / totalPossible) * 100)
}

export function renderAsciiSkillMap(
  skillMap: Record<SubskillId, SubskillProgress>,
  activeSubskill: SubskillId,
  targetLevel: 4 | 5 = 4,
): string {
  const pct = getOverallMasteryPercent(skillMap, targetLevel)
  const overallFilled = Math.round(pct / 10)
  const overallBar = '█'.repeat(overallFilled) + '░'.repeat(10 - overallFilled)
  const lines = [
    `Topic: SQL Mastery                     overall: ${overallBar} ${pct}%`,
    '--------------------------------------------------------------------',
  ]
  for (const s of SUBSKILLS) {
    const progress = skillMap[s.id]
    const filled = progress.level * 2
    const bar = '█'.repeat(filled) + '░'.repeat(10 - filled)
    const name = s.shortTitle.padEnd(20, ' ')
    const status =
      s.id === activeSubskill
        ? '<- current focus'
        : progress.level >= targetLevel
          ? `* ${LEVEL_LABELS[progress.level].toLowerCase()}`
          : ''
    lines.push(`${name} [${bar}]  ${progress.level}/5  ${status}`.trimEnd())
  }
  lines.push('--------------------------------------------------------------------')
  return lines.join('\n')
}

export function pickNextSubskill(
  skillMap: Record<SubskillId, SubskillProgress>,
  targetLevel: 4 | 5,
): SubskillId {
  // Prefer lowest-level subskill whose prerequisites are >= 2 (or earliest in curriculum)
  const incomplete = SUBSKILLS.filter((s) => skillMap[s.id].level < targetLevel)
  if (incomplete.length === 0) return SUBSKILLS[0].id
  const ready = incomplete.filter((s) =>
    s.prerequisites.every((p) => skillMap[p].level >= 2),
  )
  const pool = ready.length > 0 ? ready : incomplete
  pool.sort((a, b) => skillMap[a.id].level - skillMap[b.id].level)
  return pool[0].id
}

export function pickQuestionForSubskill(
  state: SocraticSessionState,
  subskill: SubskillId,
): QuestionCard {
  const progress = state.skillMap[subskill]
  const candidates = QUESTION_BANK.filter((q) => q.subskill === subskill)
  if (candidates.length === 0) return QUESTION_BANK[0]

  const unseen = candidates.filter(
    (q) => !progress.completedQuestionIds.includes(q.id),
  )
  const pool = unseen.length > 0 ? unseen : candidates

  const desiredTarget =
    state.difficulty === 'harder'
      ? Math.min(5, progress.level + 2)
      : state.difficulty === 'easier'
        ? Math.max(1, progress.level)
        : Math.min(5, progress.level + 1)

  const sorted = [...pool].sort(
    (a, b) =>
      Math.abs(a.levelTarget - desiredTarget) -
      Math.abs(b.levelTarget - desiredTarget),
  )
  return sorted[0]
}

export function advanceDiagnostic(
  state: SocraticSessionState,
  isCorrect: boolean,
  studentAnswerLabel: string,
): SocraticSessionState {
  const currentCard = DIAGNOSTIC_QUESTIONS[state.diagnosticIndex]
  const nextAnswers = [
    ...state.diagnosticAnswers,
    {
      questionId: currentCard.id,
      subskill: currentCard.subskill,
      correct: isCorrect,
    },
  ]

  const nextMessages = [
    ...state.messages,
    makeMsg('student', studentAnswerLabel),
  ]

  const nextIdx = state.diagnosticIndex + 1
  if (nextIdx < DIAGNOSTIC_QUESTIONS.length) {
    const nextCard = DIAGNOSTIC_QUESTIONS[nextIdx]
    return {
      ...state,
      diagnosticIndex: nextIdx,
      diagnosticAnswers: nextAnswers,
      activeSubskill: nextCard.subskill,
      currentQuestionId: nextCard.id,
      turnCount: state.turnCount + 1,
      messages: [
        ...nextMessages,
        makeMsg('tutor', `Recorded. Moving to diagnostic ${nextIdx + 1} of ${DIAGNOSTIC_QUESTIONS.length}.`, {
          tag: 'diagnostic',
        }),
      ],
    }
  }

  // Diagnostic complete: compute initial 0-5 Skill Map
  const skillMap = createInitialSkillMap()
  const scoreMap = new Map<SubskillId, boolean>()
  for (const a of nextAnswers) {
    scoreMap.set(a.subskill, a.correct)
  }

  skillMap.filtering_nulls.level = scoreMap.get('filtering_nulls') ? 3 : 1
  skillMap.joins.level = scoreMap.get('joins') ? 3 : 1
  skillMap.grouping.level = scoreMap.get('grouping') ? 3 : 1
  skillMap.windows.level = scoreMap.get('windows') ? 3 : 0
  skillMap.execution_order.level =
    scoreMap.get('grouping') && scoreMap.get('joins') ? 2 : 1
  skillMap.subqueries.level =
    scoreMap.get('filtering_nulls') && scoreMap.get('joins') ? 2 : 1

  const recommended = pickNextSubskill(skillMap, state.targetLevel)
  const tempState: SocraticSessionState = {
    ...state,
    phase: 'learning',
    diagnosticAnswers: nextAnswers,
    skillMap,
    activeSubskill: recommended,
  }
  const firstLesson = pickQuestionForSubskill(tempState, recommended)

  return {
    ...tempState,
    currentQuestionId: firstLesson.id,
    attemptCount: 0,
    usedAssistOnCurrent: false,
    turnCount: state.turnCount + 1,
    messages: [
      ...nextMessages,
      makeMsg(
        'tutor',
        `Diagnostic complete. Your initial Skill Map is ready (check the Skill Map tab anytime, or click any topic to override). Starting focus: ${SUBSKILL_MAP[recommended].title}.`,
        { tag: 'mastery' },
      ),
    ],
  }
}

export function skipDiagnosticToLearning(
  state: SocraticSessionState,
  startingSubskill: SubskillId = 'joins',
): SocraticSessionState {
  const skillMap = createInitialSkillMap()
  skillMap.filtering_nulls.level = 1
  skillMap.joins.level = 1
  skillMap.execution_order.level = 1
  const nextState: SocraticSessionState = {
    ...state,
    phase: 'learning',
    skillMap,
    activeSubskill: startingSubskill,
    attemptCount: 0,
    usedAssistOnCurrent: false,
    awaitingDevilsAdvocate: false,
    awaitingDisambiguation: false,
    isSpacedReviewTurn: false,
  }
  const q = pickQuestionForSubskill(nextState, startingSubskill)
  return {
    ...nextState,
    currentQuestionId: q.id,
    messages: [
      ...state.messages,
      makeMsg(
        'tutor',
        `Jumped straight into ${SUBSKILL_MAP[startingSubskill].title}. We will calibrate your level strictly from demonstrated answers.`,
        { tag: 'mastery' },
      ),
    ],
  }
}

export function switchActiveSubskill(
  state: SocraticSessionState,
  subskill: SubskillId,
): SocraticSessionState {
  const baseState: SocraticSessionState = {
    ...state,
    phase: state.phase === 'diagnostic' ? 'learning' : state.phase,
    activeSubskill: subskill,
    attemptCount: 0,
    usedAssistOnCurrent: false,
    awaitingDevilsAdvocate: false,
    awaitingDisambiguation: false,
    isSpacedReviewTurn: false,
  }
  const q = pickQuestionForSubskill(baseState, subskill)
  return {
    ...baseState,
    currentQuestionId: q.id,
    messages: [
      ...state.messages,
      makeMsg('system', `Switched focus to ${SUBSKILL_MAP[subskill].title}.`),
    ],
  }
}

function advanceToNextCard(
  state: SocraticSessionState,
  extraMessage?: DialogueMessage,
): SocraticSessionState {
  const messages = extraMessage ? [...state.messages, extraMessage] : [...state.messages]

  // Final assessment progression
  if (state.phase === 'final_assessment') {
    const nextIdx = state.finalAssessmentIndex + 1
    if (nextIdx < state.finalAssessmentQueue.length) {
      const nextQId = state.finalAssessmentQueue[nextIdx]
      const nextCard = ALL_QUESTIONS_BY_ID[nextQId]
      return {
        ...state,
        finalAssessmentIndex: nextIdx,
        activeSubskill: nextCard.subskill,
        currentQuestionId: nextQId,
        attemptCount: 0,
        usedAssistOnCurrent: false,
        awaitingDevilsAdvocate: false,
        awaitingDisambiguation: false,
        messages,
      }
    }
    const passedRatio =
      state.finalAssessmentPassedCount /
      Math.max(1, state.finalAssessmentQueue.length)
    if (passedRatio >= 0.75) {
      return {
        ...state,
        phase: 'mastered',
        attemptCount: 0,
        awaitingDevilsAdvocate: false,
        awaitingDisambiguation: false,
        messages: [
          ...messages,
          makeMsg(
            'tutor',
            `Final assessment passed (${state.finalAssessmentPassedCount}/${state.finalAssessmentQueue.length}). Every subskill has reached your target mastery bar. Inspect your Skill Map for any remaining edge-case drills.`,
            { tag: 'mastery' },
          ),
        ],
      }
    }
    const weakest = pickNextSubskill(state.skillMap, state.targetLevel)
    const retryCard = pickQuestionForSubskill(state, weakest)
    return {
      ...state,
      phase: 'learning',
      activeSubskill: weakest,
      currentQuestionId: retryCard.id,
      attemptCount: 0,
      awaitingDevilsAdvocate: false,
      awaitingDisambiguation: false,
      messages: [
        ...messages,
        makeMsg(
          'tutor',
          `Final assessment score: ${state.finalAssessmentPassedCount}/${state.finalAssessmentQueue.length}. Returning to targeted drills on ${SUBSKILL_MAP[weakest].title}.`,
          { tag: 'review' },
        ),
      ],
    }
  }

  // Check if all subskills hit targetLevel -> launch Final Mixed Assessment!
  const allMastered = SUBSKILLS.every(
    (s) => state.skillMap[s.id].level >= state.targetLevel,
  )
  if (allMastered) {
    const finalQueue = [
      'null_retest_not_in',
      'join_explain_1',
      'group_explain_1',
      'subq_explain_2',
      'win_explain_1',
      CAPSTONE_QUESTION.id,
    ]
    const firstFinal = ALL_QUESTIONS_BY_ID[finalQueue[0]]
    return {
      ...state,
      phase: 'final_assessment',
      finalAssessmentQueue: finalQueue,
      finalAssessmentIndex: 0,
      finalAssessmentPassedCount: 0,
      activeSubskill: firstFinal.subskill,
      currentQuestionId: firstFinal.id,
      attemptCount: 0,
      usedAssistOnCurrent: false,
      awaitingDevilsAdvocate: false,
      awaitingDisambiguation: false,
      isSpacedReviewTurn: false,
      messages: [
        ...messages,
        makeMsg(
          'tutor',
          `Every subskill has reached ${state.targetLevel}/5. Launching the Final Mixed Assessment (${finalQueue.length} mixed checks ending with the integrative SQL capstone).`,
          { tag: 'mastery' },
        ),
      ],
    }
  }

  // Pending isomorphic re-test right after an explanation?
  if (state.pendingRetestQueue.length > 0) {
    const [nextRetest, ...rest] = state.pendingRetestQueue
    return {
      ...state,
      pendingRetestQueue: rest,
      activeSubskill: nextRetest.subskill,
      currentQuestionId: nextRetest.questionId,
      attemptCount: 0,
      usedAssistOnCurrent: false,
      awaitingDevilsAdvocate: false,
      awaitingDisambiguation: false,
      isSpacedReviewTurn: false,
      messages: [
        ...messages,
        makeMsg(
          'tutor',
          'Re-testing the same underlying principle from a different angle to make sure it stuck.',
          { tag: 'review' },
        ),
      ],
    }
  }

  // Surprise interleaved spaced review every 4 turns on an earlier practiced subskill!
  if (state.turnCount > 0 && state.turnCount % 4 === 0 && !state.isSpacedReviewTurn) {
    const reviewCandidates = SUBSKILLS.filter(
      (s) =>
        s.id !== state.activeSubskill &&
        state.skillMap[s.id].level >= 2 &&
        state.turnCount - state.skillMap[s.id].lastPracticedTurn >= 2,
    )
    if (reviewCandidates.length > 0) {
      const targetSub = reviewCandidates[0].id
      const reviewCard = pickQuestionForSubskill(state, targetSub)
      return {
        ...state,
        activeSubskill: targetSub,
        currentQuestionId: reviewCard.id,
        attemptCount: 0,
        usedAssistOnCurrent: false,
        awaitingDevilsAdvocate: false,
        awaitingDisambiguation: false,
        isSpacedReviewTurn: true,
        messages: [
          ...messages,
          makeMsg(
            'tutor',
            `Surprise spaced review on ${SUBSKILL_MAP[targetSub].title}. Missing a review drops your mastery level, so take your time.`,
            { tag: 'review' },
          ),
        ],
      }
    }
  }

  // Continue current subskill if below target, otherwise move to next recommended subskill
  const nextSub =
    state.skillMap[state.activeSubskill].level < state.targetLevel
      ? state.activeSubskill
      : pickNextSubskill(state.skillMap, state.targetLevel)

  const nextCard = pickQuestionForSubskill(state, nextSub)
  return {
    ...state,
    activeSubskill: nextSub,
    currentQuestionId: nextCard.id,
    attemptCount: 0,
    usedAssistOnCurrent: false,
    awaitingDevilsAdvocate: false,
    awaitingDisambiguation: false,
    isSpacedReviewTurn: false,
    messages,
  }
}

export function applyCorrectOutcome(
  state: SocraticSessionState,
  studentText: string,
  extra?: {
    grade?: SemanticGradeResult
    executionDiff?: ExecutionDiffResult
    code?: string
    skipDevilsAdvocate?: boolean
  },
): SocraticSessionState {
  const card = ALL_QUESTIONS_BY_ID[state.currentQuestionId]
  const nextMessages = [
    ...state.messages,
    makeMsg('student', studentText, {
      code: extra?.code,
      grade: extra?.grade,
      executionDiff: extra?.executionDiff,
    }),
  ]

  // Trigger Devil's Advocate if the card has one and we haven't done it yet on this card
  if (
    card.devilsAdvocate &&
    !state.awaitingDevilsAdvocate &&
    !extra?.skipDevilsAdvocate &&
    !state.usedAssistOnCurrent &&
    state.phase === 'learning'
  ) {
    return {
      ...state,
      awaitingDevilsAdvocate: true,
      awaitingDisambiguation: false,
      turnCount: state.turnCount + 1,
      messages: [
        ...nextMessages,
        makeMsg('tutor', card.devilsAdvocate.pushback, {
          tag: 'devils_advocate',
        }),
      ],
    }
  }

  // Strict Jane Street mastery update: requires 2+ independent checks, >= 1 unprompted recall
  const prev = state.skillMap[card.subskill]
  const wasUnprompted = !state.usedAssistOnCurrent && state.attemptCount <= 1
  const newChecks = prev.independentChecksAtLevel + 1
  const newUnprompted = prev.hasUnpromptedRecallAtLevel || wasUnprompted
  const completedIds = prev.completedQuestionIds.includes(card.id)
    ? prev.completedQuestionIds
    : [...prev.completedQuestionIds, card.id]

  let newLevel = prev.level
  let resetChecks = newChecks
  let resetUnprompted = newUnprompted
  let levelNotice = ''

  if (newChecks >= 2 && newUnprompted && prev.level < 5) {
    // Level 5 requires edge-case / capstone or Devil's Advocate defense
    if (prev.level < 4 || card.levelTarget >= 5 || state.awaitingDevilsAdvocate) {
      newLevel = Math.min(5, prev.level + 1)
      resetChecks = 0
      resetUnprompted = false
      levelNotice = ` ${SUBSKILL_MAP[card.subskill].shortTitle} rose to ${newLevel}/5 (${LEVEL_LABELS[newLevel]}).`
    }
  } else if (prev.level === 0 && wasUnprompted) {
    newLevel = 1
    resetChecks = 0
    resetUnprompted = false
    levelNotice = ` ${SUBSKILL_MAP[card.subskill].shortTitle} moved to 1/5.`
  }

  const nextSkillMap: Record<SubskillId, SubskillProgress> = {
    ...state.skillMap,
    [card.subskill]: {
      ...prev,
      level: newLevel,
      independentChecksAtLevel: resetChecks,
      hasUnpromptedRecallAtLevel: resetUnprompted,
      completedQuestionIds: completedIds,
      lastPracticedTurn: state.turnCount + 1,
    },
  }

  const confirmation = state.usedAssistOnCurrent
    ? `Correct. Because you used an assist on this card, it will not count as unprompted mastery yet.${levelNotice}`
    : newLevel > prev.level
      ? `Confirmed.${levelNotice}`
      : `Confirmed (${resetChecks}/2 independent checks toward level ${Math.min(5, prev.level + 1)}).`

  const today = getTodayKey()
  let nextStreak = state.streakDays || 1
  if (state.lastActiveDate && state.lastActiveDate !== today) {
    const prevDate = new Date(state.lastActiveDate)
    const currDate = new Date(today)
    const diffDays = Math.round(
      (currDate.getTime() - prevDate.getTime()) / (1000 * 60 * 60 * 24),
    )
    nextStreak = diffDays === 1 ? nextStreak + 1 : 1
  }

  const updatedState: SocraticSessionState = {
    ...state,
    skillMap: nextSkillMap,
    turnCount: state.turnCount + 1,
    streakDays: nextStreak,
    lastActiveDate: today,
    totalSolved: (state.totalSolved || 0) + 1,
    lastLevelUpNotice:
      newLevel > prev.level
        ? `${SUBSKILL_MAP[card.subskill].shortTitle} reached Level ${newLevel}/5 (${LEVEL_LABELS[newLevel]})`
        : null,
    finalAssessmentPassedCount:
      state.phase === 'final_assessment'
        ? state.finalAssessmentPassedCount + 1
        : state.finalAssessmentPassedCount,
    messages: nextMessages,
  }

  return advanceToNextCard(
    updatedState,
    makeMsg('tutor', confirmation, { tag: 'mastery' }),
  )
}

export function applyIncorrectOutcome(
  state: SocraticSessionState,
  studentText: string,
  options: {
    grade?: SemanticGradeResult
    executionDiff?: ExecutionDiffResult
    code?: string
    misconceptionId?: string | null
    isVague?: boolean
    isLowConfidence?: boolean
  },
): SocraticSessionState {
  const card = ALL_QUESTIONS_BY_ID[state.currentQuestionId]
  const nextAttempt = state.attemptCount + 1

  const nextMessages = [
    ...state.messages,
    makeMsg('student', studentText, {
      code: options.code,
      grade: options.grade,
      executionDiff: options.executionDiff,
    }),
  ]

  // Low-confidence safety net: ask crisp 3-option disambiguation instead of guessing!
  if (options.isLowConfidence && card.disambiguationOptions?.length) {
    return {
      ...state,
      awaitingDisambiguation: true,
      turnCount: state.turnCount + 1,
      messages: [
        ...nextMessages,
        makeMsg(
          'tutor',
          'I want to make sure I followed your reasoning accurately. Pick the statement below that is closest to what you meant.',
          { tag: 'probe' },
        ),
      ],
    }
  }

  // If this was a surprise spaced review and the user missed it, lower mastery level by 1
  let nextSkillMap = state.skillMap
  let spacedReviewNote = ''
  if (state.isSpacedReviewTurn && state.attemptCount === 0) {
    const prev = state.skillMap[card.subskill]
    const lowered = Math.max(1, prev.level - 1)
    nextSkillMap = {
      ...state.skillMap,
      [card.subskill]: {
        ...prev,
        level: lowered,
        independentChecksAtLevel: 0,
        hasUnpromptedRecallAtLevel: false,
        misconceptionsSeen:
          options.misconceptionId &&
          !prev.misconceptionsSeen.includes(options.misconceptionId)
            ? [...prev.misconceptionsSeen, options.misconceptionId]
            : prev.misconceptionsSeen,
      },
    }
    if (lowered < prev.level) {
      spacedReviewNote = `Spaced review missed (${SUBSKILL_MAP[card.subskill].shortTitle} dropped to ${lowered}/5). `
    }
  } else if (options.misconceptionId) {
    const prev = state.skillMap[card.subskill]
    if (!prev.misconceptionsSeen.includes(options.misconceptionId)) {
      nextSkillMap = {
        ...state.skillMap,
        [card.subskill]: {
          ...prev,
          misconceptionsSeen: [...prev.misconceptionsSeen, options.misconceptionId],
        },
      }
    }
  }

  // After 3 failed attempts, reveal concise explanation and queue an isomorphic re-test!
  if (nextAttempt >= 3) {
    const retestCard = QUESTION_BANK.find(
      (q) => q.isRetestOf === card.id || (q.subskill === card.subskill && q.id !== card.id),
    )
    const nextQueue = retestCard
      ? [
          ...state.pendingRetestQueue,
          { subskill: card.subskill, questionId: retestCard.id },
        ]
      : state.pendingRetestQueue

    const explainState: SocraticSessionState = {
      ...state,
      skillMap: nextSkillMap,
      attemptCount: 0,
      usedAssistOnCurrent: true,
      awaitingDisambiguation: false,
      pendingRetestQueue: nextQueue,
      turnCount: state.turnCount + 1,
      messages: [
        ...nextMessages,
        makeMsg('tutor', `${spacedReviewNote}${card.directExplanation}`, {
          tag: 'explanation',
        }),
      ],
    }
    return advanceToNextCard(explainState)
  }

  // Select the sharpest non-leaking Socratic follow-up probe!
  let probe = nextAttempt === 1 ? card.genericProbeAttempt1 : card.genericProbeAttempt2

  if (options.isVague) {
    probe = card.vagueProbe
  } else {
    const matchedMisc =
      card.misconceptions.find((m) => m.id === options.misconceptionId) ??
      (options.executionDiff
        ? card.misconceptions.find(
            (m) => m.diffSignature === options.executionDiff?.signature,
          )
        : undefined)

    if (matchedMisc) {
      probe =
        nextAttempt === 1 ? matchedMisc.probeAttempt1 : matchedMisc.probeAttempt2
    } else if (options.executionDiff?.missingSample) {
      const sampleText = Object.entries(options.executionDiff.missingSample)
        .map(([k, v]) => `${k}=${v === null ? 'NULL' : v}`)
        .join(', ')
      probe = `Not quite. Your output is missing a key row (${sampleText}). ${probe}`
    } else if (options.executionDiff?.extraSample) {
      const sampleText = Object.entries(options.executionDiff.extraSample)
        .map(([k, v]) => `${k}=${v === null ? 'NULL' : v}`)
        .join(', ')
      probe = `Look closely: your query emitted an extra row (${sampleText}). ${probe}`
    }
  }

  return {
    ...state,
    skillMap: nextSkillMap,
    attemptCount: nextAttempt,
    awaitingDisambiguation: false,
    turnCount: state.turnCount + 1,
    messages: [
      ...nextMessages,
      makeMsg('tutor', `${spacedReviewNote}${probe}`, { tag: 'probe' }),
    ],
  }
}

export function triggerJustTellMe(state: SocraticSessionState): SocraticSessionState {
  const card = ALL_QUESTIONS_BY_ID[state.currentQuestionId]
  const retestCard = QUESTION_BANK.find(
    (q) => q.isRetestOf === card.id || (q.subskill === card.subskill && q.id !== card.id),
  )
  const nextQueue = retestCard
    ? [...state.pendingRetestQueue, { subskill: card.subskill, questionId: retestCard.id }]
    : state.pendingRetestQueue

  const updated: SocraticSessionState = {
    ...state,
    usedAssistOnCurrent: true,
    attemptCount: 0,
    awaitingDevilsAdvocate: false,
    awaitingDisambiguation: false,
    pendingRetestQueue: nextQueue,
    turnCount: state.turnCount + 1,
    messages: [
      ...state.messages,
      makeMsg('student', 'Just tell me'),
      makeMsg(
        'tutor',
        `${card.directExplanation}${card.expectedSql ? `\n\nReference query:\n${card.expectedSql}` : ''}`,
        { tag: 'explanation' },
      ),
    ],
  }
  return advanceToNextCard(updated)
}

export function serializeSessionToken(state: SocraticSessionState): string {
  const compact = {
    v: 1,
    p: state.phase,
    t: state.targetLevel,
    d: state.difficulty,
    a: state.activeSubskill,
    q: state.currentQuestionId,
    m: SUBSKILLS.map((s) => [
      s.id,
      state.skillMap[s.id].level,
      state.skillMap[s.id].independentChecksAtLevel,
      state.skillMap[s.id].completedQuestionIds,
    ]),
  }
  return `DIALECTIC-SQL:${btoa(JSON.stringify(compact))}`
}

export function deserializeSessionToken(token: string): SocraticSessionState | null {
  try {
    const cleaned = token.trim().replace(/^DIALECTIC-SQL:/, '')
    const parsed = JSON.parse(atob(cleaned))
    if (!parsed || parsed.v !== 1 || !Array.isArray(parsed.m)) return null
    const base = createInitialSession()
    const skillMap = createInitialSkillMap()
    for (const entry of parsed.m) {
      const [id, level, checks, completed] = entry as [
        SubskillId,
        number,
        number,
        string[],
      ]
      if (skillMap[id]) {
        skillMap[id].level = Math.max(0, Math.min(5, Number(level) || 0))
        skillMap[id].independentChecksAtLevel = Number(checks) || 0
        skillMap[id].completedQuestionIds = Array.isArray(completed) ? completed : []
      }
    }
    const activeSubskill: SubskillId = SUBSKILL_MAP[parsed.a as SubskillId]
      ? (parsed.a as SubskillId)
      : 'joins'
    const currentQuestionId = ALL_QUESTIONS_BY_ID[parsed.q]
      ? parsed.q
      : QUESTION_BANK[0].id
    return {
      ...base,
      phase: parsed.p || 'learning',
      targetLevel: parsed.t === 5 ? 5 : 4,
      difficulty: parsed.d || 'standard',
      skillMap,
      activeSubskill,
      currentQuestionId,
      messages: [
        makeMsg(
          'tutor',
          `Resumed your saved session. Active focus: ${SUBSKILL_MAP[activeSubskill].title}.`,
          { tag: 'mastery' },
        ),
      ],
    }
  } catch {
    return null
  }
}

export function saveSessionToStorage(state: SocraticSessionState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSessionFromStorage(): SocraticSessionState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as SocraticSessionState
    if (!parsed || !parsed.skillMap || !ALL_QUESTIONS_BY_ID[parsed.currentQuestionId]) {
      return null
    }
    return {
      ...parsed,
      streakDays: parsed.streakDays ?? 1,
      lastActiveDate: parsed.lastActiveDate ?? getTodayKey(),
      totalSolved: parsed.totalSolved ?? 0,
      lastLevelUpNotice: parsed.lastLevelUpNotice ?? null,
    }
  } catch {
    return null
  }
}
