import { useEffect, useState } from 'react'
import {
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CornerDownLeft,
  Eye,
  HelpCircle,
  History,
  Play,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react'
import {
  ALL_QUESTIONS_BY_ID,
  LEVEL_LABELS,
  SUBSKILL_MAP,
  SUBSKILLS,
} from '../data/curriculum'
import { semanticGrader } from '../engine/semanticGrader'
import { compareSqlQueries } from '../engine/sqliteEngine'
import type {
  DialogueMessage,
  ExecutionDiffResult,
  QuestionCard,
  SemanticGradeResult,
  SocraticSessionState,
  SubskillId,
} from '../types/socratic'
import { LiveTablesPanel } from './LiveTablesPanel'
import { OutputDiffPanel } from './OutputDiffPanel'
import { HighlightedSql, SqlCodeBlock, SqlCodeEditor } from './SqlCodeBlock'
import { ExecutionOrderVisualizer } from './visualizations/ExecutionOrderVisualizer'
import { GroupWindowVisualizer } from './visualizations/GroupWindowVisualizer'
import { IndexScanVisualizer } from './visualizations/IndexScanVisualizer'
import { JoinPipelineVisualizer } from './visualizations/JoinPipelineVisualizer'
import { NullTruthMatrix } from './visualizations/NullTruthMatrix'

interface SocraticWorkspaceProps {
  session: SocraticSessionState
  onDiagnosticAnswer: (isCorrect: boolean, label: string) => void
  onSkipDiagnostic: () => void
  onCorrectAnswer: (
    studentText: string,
    extra?: {
      grade?: SemanticGradeResult
      executionDiff?: ExecutionDiffResult
      code?: string
      skipDevilsAdvocate?: boolean
    },
  ) => void
  onIncorrectAnswer: (
    studentText: string,
    options: {
      grade?: SemanticGradeResult
      executionDiff?: ExecutionDiffResult
      code?: string
      misconceptionId?: string | null
      isVague?: boolean
      isLowConfidence?: boolean
    },
  ) => void
  onJustTellMe: () => void
  onSelectSubskill: (id: SubskillId) => void
  onChangeDifficulty: (d: 'easier' | 'standard' | 'harder') => void
  onOpenSkillMap: () => void
}

type StudioPaneTab = 'visual' | 'tables' | 'output'

export function SocraticWorkspace({
  session,
  onDiagnosticAnswer,
  onSkipDiagnostic,
  onCorrectAnswer,
  onIncorrectAnswer,
  onJustTellMe,
  onSelectSubskill,
  onChangeDifficulty,
  onOpenSkillMap,
}: SocraticWorkspaceProps) {
  const card: QuestionCard = ALL_QUESTIONS_BY_ID[session.currentQuestionId]
  const subskillMeta = SUBSKILL_MAP[card.subskill]
  const progress = session.skillMap[card.subskill]

  const [explainInput, setExplainInput] = useState('')
  const [sqlInput, setSqlInput] = useState(card.starterSql ?? '')
  const [isEvaluating, setIsEvaluating] = useState(false)
  const [lastDiff, setLastDiff] = useState<ExecutionDiffResult | null>(null)
  const [rightTab, setRightTab] = useState<StudioPaneTab>(
    card.kind === 'sql_write' ? 'tables' : 'visual',
  )
  const [showMobileViz, setShowMobileViz] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const [showNeuralTrace, setShowNeuralTrace] = useState(false)

  useEffect(() => {
    setSqlInput(card.starterSql ?? '')
    setExplainInput('')
    setLastDiff(null)
    setShowNeuralTrace(false)
    setRightTab(card.kind === 'sql_write' ? 'tables' : 'visual')
  }, [card.id, card.kind, card.starterSql])

  async function handleExplainSubmit(e: React.FormEvent) {
    e.preventDefault()
    const text = explainInput.trim()
    if (!text || isEvaluating) return
    setIsEvaluating(true)
    const grade = await semanticGrader.gradeExplanation(text, card)
    setIsEvaluating(false)
    setExplainInput('')

    if (grade.verdict === 'correct') {
      onCorrectAnswer(text, { grade })
    } else if (grade.verdict === 'low_confidence') {
      onIncorrectAnswer(text, { grade, isLowConfidence: true })
    } else {
      onIncorrectAnswer(text, {
        grade,
        misconceptionId: grade.matchedMisconceptionId,
        isVague: grade.verdict === 'vague',
      })
    }
  }

  async function handleSqlPreview() {
    if (!card.expectedSql || isEvaluating) return
    setIsEvaluating(true)
    const diff = await compareSqlQueries(sqlInput, card.expectedSql, card.orderMatters)
    setLastDiff(diff)
    setRightTab('output')
    setIsEvaluating(false)
  }

  async function handleSqlSubmit() {
    if (!card.expectedSql || isEvaluating) return
    setIsEvaluating(true)
    const diff = await compareSqlQueries(sqlInput, card.expectedSql, card.orderMatters)
    setLastDiff(diff)
    setRightTab('output')
    setIsEvaluating(false)

    if (diff.isMatch) {
      onCorrectAnswer(`Executed SQL (${diff.userResult.rowCount} rows matched)`, {
        code: sqlInput.trim(),
        executionDiff: diff,
      })
    } else {
      onIncorrectAnswer(`Ran SQL: ${diff.summary}`, {
        code: sqlInput.trim(),
        executionDiff: diff,
      })
    }
  }

  function handlePredictChoice(optId: string) {
    const opt = card.predictOptions?.find((o) => o.id === optId)
    if (!opt) return
    if (session.phase === 'diagnostic') {
      onDiagnosticAnswer(opt.isCorrect, opt.label)
      return
    }
    if (opt.isCorrect) {
      onCorrectAnswer(opt.label)
    } else {
      onIncorrectAnswer(opt.label, { misconceptionId: opt.misconceptionId ?? null })
    }
  }

  function handleFlawLineClick(lineNumber: number) {
    const line = card.flawLines?.find((l) => l.lineNumber === lineNumber)
    if (!line) return
    const label = `Selected line ${line.lineNumber}: ${line.code.trim()}`
    if (session.phase === 'diagnostic') {
      onDiagnosticAnswer(Boolean(line.isBuggy), label)
      return
    }
    if (line.isBuggy) {
      onCorrectAnswer(label)
    } else {
      onIncorrectAnswer(label, { misconceptionId: null })
    }
  }

  function handleDevilsAdvocateChoice(optId: string) {
    const da = card.devilsAdvocate
    const opt = da?.options.find((o) => o.id === optId)
    if (!opt) return
    if (opt.isCorrectDefense) {
      onCorrectAnswer(`Defense: ${opt.label}`, { skipDevilsAdvocate: true })
    } else {
      onIncorrectAnswer(`Conceded: ${opt.label}`, { misconceptionId: null })
    }
  }

  function handleDisambiguationChoice(optId: string) {
    const opt = card.disambiguationOptions?.find((o) => o.id === optId)
    if (!opt) return
    if (opt.mapsTo === 'correct') {
      onCorrectAnswer(opt.label)
    } else {
      onIncorrectAnswer(opt.label, {
        misconceptionId: opt.mapsTo === 'vague' ? null : opt.mapsTo,
        isVague: opt.mapsTo === 'vague',
      })
    }
  }

  function appendSqlChip(snippet: string) {
    setSqlInput((prev) => {
      const trimmed = prev.trimEnd()
      if (trimmed.includes(snippet)) return prev
      return trimmed ? `${trimmed}\n${snippet}` : snippet
    })
  }

  function renderVisualizer() {
    switch (card.visualizerMode) {
      case 'join_pipeline':
        return <JoinPipelineVisualizer key={card.id} preset={card.visualizerPreset} />
      case 'null_matrix':
        return <NullTruthMatrix key={card.id} preset={card.visualizerPreset} />
      case 'group_window':
        return <GroupWindowVisualizer key={card.id} preset={card.visualizerPreset} />
      case 'index_scan':
        return <IndexScanVisualizer key={card.id} preset={card.visualizerPreset} />
      case 'execution_order':
      default:
        return <ExecutionOrderVisualizer key={card.id} />
    }
  }

  function renderRightStudioContent() {
    if (rightTab === 'tables') return <LiveTablesPanel />
    if (rightTab === 'output') return <OutputDiffPanel diff={lastDiff} />
    return renderVisualizer()
  }

  function renderFormattedText(text: string) {
    const parts = text.split(/(`[^`]+`)/g)
    return parts.map((part, idx) =>
      part.startsWith('`') && part.endsWith('`') && part.length > 2 ? (
        <code key={idx} className="inline-sql-code mono">
          {part.slice(1, -1)}
        </code>
      ) : (
        <span key={idx}>{part}</span>
      ),
    )
  }

  // Pull the latest tutor feedback + latest graded student turn cleanly (no cramped inner scrollbox!)
  const latestTutorMsg: DialogueMessage | undefined = [...session.messages]
    .reverse()
    .find((m) => m.role === 'tutor')
  const latestStudentMsg: DialogueMessage | undefined = [...session.messages]
    .reverse()
    .find((m) => m.role === 'student')
  const earlierMessages = session.messages.slice(-8, -1)

  return (
    <div className="workspace-shell">
      {/* Unified Architectural Subskill Progress Rail */}
      <div className="topic-rail" aria-label="SQL subskill progress">
        <div className="topic-rail-inner">
          {SUBSKILLS.map((sub) => {
            const p = session.skillMap[sub.id]
            const isActive = card.subskill === sub.id
            const mastered = p.level >= session.targetLevel
            const fillPct = Math.round((p.level / 5) * 100)
            return (
              <button
                key={sub.id}
                type="button"
                className={`topic-rail-item ${isActive ? 'active' : ''} ${mastered ? 'mastered' : ''}`}
                onClick={() => onSelectSubskill(sub.id)}
              >
                <div className="topic-rail-top">
                  <span className="topic-step-name">{sub.shortTitle}</span>
                  <span className="topic-step-lvl mono">{p.level}/5</span>
                </div>
                <div className="topic-rail-track" aria-hidden="true">
                  <div
                    className="topic-rail-fill"
                    style={{ width: `${fillPct}%` }}
                  />
                </div>
              </button>
            )
          })}
        </div>
      </div>

      <div className="workspace-grid">
        {/* LEFT COLUMN: Calm, Distraction-Free Socratic Flow */}
        <section className="socratic-column" aria-label="Socratic tutoring session">
          {session.phase === 'mastered' ? (
            <div className="mastery-complete-card">
              <div className="mastery-icon-wrap">
                <CheckCircle2 size={32} />
              </div>
              <h1 className="question-h1">SQL Mastery Target Reached</h1>
              <p className="question-prompt">
                You passed the final mixed assessment and reached your {session.targetLevel}/5 mastery bar across all six SQL subskills. Inspect your Skill Map to raise your bar to 5/5 or drill any interview topic.
              </p>
              <button type="button" className="primary-btn" onClick={onOpenSkillMap}>
                Inspect Final Skill Map
              </button>
            </div>
          ) : (
            <div className="question-stage">
              {session.lastLevelUpNotice && (
                <div className="levelup-banner" role="status">
                  <Award size={16} />
                  <span>{session.lastLevelUpNotice}</span>
                </div>
              )}

              <div className="question-meta-row">
                <span className="meta-context">
                  {session.phase === 'diagnostic'
                    ? `Diagnostic placement (${session.diagnosticIndex + 1} of 4)`
                    : session.phase === 'final_assessment'
                      ? `Final assessment (${session.finalAssessmentIndex + 1} of ${session.finalAssessmentQueue.length})`
                      : session.isSpacedReviewTurn
                        ? `Surprise spaced review: ${subskillMeta.title}`
                        : `${subskillMeta.title} (${LEVEL_LABELS[progress.level]}, ${progress.level}/5)`}
                </span>

                <div className="meta-actions">
                  {earlierMessages.length > 0 && (
                    <button
                      type="button"
                      className="text-link-btn"
                      onClick={() => setShowHistory((h) => !h)}
                    >
                      <History size={14} />
                      <span>{showHistory ? 'Hide history' : 'History'}</span>
                    </button>
                  )}
                  {session.phase === 'diagnostic' && (
                    <button
                      type="button"
                      className="text-link-btn"
                      onClick={onSkipDiagnostic}
                    >
                      Skip diagnostic
                    </button>
                  )}
                </div>
              </div>

              <h1 className="question-h1">{card.title}</h1>
              <p className="question-prompt">{renderFormattedText(card.prompt)}</p>

              {card.codeSnippet && <SqlCodeBlock code={card.codeSnippet} />}

              {/* Mobile inline drawer toggle */}
              <button
                type="button"
                className="mobile-viz-toggle"
                onClick={() => setShowMobileViz((v) => !v)}
                aria-expanded={showMobileViz}
              >
                <Eye size={16} />
                <span>
                  {showMobileViz
                    ? 'Hide interactive visual & tables'
                    : 'Open interactive visual & live tables'}
                </span>
                {showMobileViz ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </button>

              {showMobileViz && (
                <div className="mobile-viz-drawer">
                  <div className="studio-right-tabs mobile-tabs">
                    <div className="segmented-control">
                      <button
                        type="button"
                        className={rightTab === 'visual' ? 'seg-btn active' : 'seg-btn'}
                        onClick={() => setRightTab('visual')}
                      >
                        Visual Lab
                      </button>
                      <button
                        type="button"
                        className={rightTab === 'tables' ? 'seg-btn active' : 'seg-btn'}
                        onClick={() => setRightTab('tables')}
                      >
                        Live Tables
                      </button>
                      {card.kind === 'sql_write' && (
                        <button
                          type="button"
                          className={rightTab === 'output' ? 'seg-btn active' : 'seg-btn'}
                          onClick={() => setRightTab('output')}
                        >
                          Output Diff
                        </button>
                      )}
                    </div>
                  </div>
                  {renderRightStudioContent()}
                </div>
              )}

              {/* Optional Collapsible Turn History */}
              {showHistory && earlierMessages.length > 0 && (
                <div className="history-drawer">
                  {earlierMessages.map((msg) => (
                    <div key={msg.id} className={`history-row role-${msg.role}`}>
                      <span className="history-who">
                        {msg.role === 'student' ? 'You' : 'Tutor'}
                      </span>
                      <span className="history-body">{renderFormattedText(msg.text)}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Active Tutor Feedback Surface (clean, un-trapped, zero scrollbar!) */}
              {latestTutorMsg && (
                <div
                  className={`tutor-feedback-card ${latestTutorMsg.tag ? `tag-${latestTutorMsg.tag}` : ''}`}
                  aria-live="polite"
                >
                  <div className="feedback-header">
                    <span className="feedback-label">
                      {latestTutorMsg.tag === 'devils_advocate'
                        ? "Devil's Advocate"
                        : latestTutorMsg.tag === 'explanation'
                          ? 'Direct explanation'
                          : latestTutorMsg.tag === 'mastery'
                            ? 'Progress'
                            : latestTutorMsg.tag === 'probe'
                              ? 'Socratic probe'
                              : 'Tutor'}
                    </span>

                    {latestStudentMsg?.grade && (
                      <button
                        type="button"
                        className="trace-link-btn mono"
                        onClick={() => setShowNeuralTrace((v) => !v)}
                      >
                        <span>
                          {latestStudentMsg.grade.engine === 'custom-onnx'
                            ? 'Custom ONNX CPU'
                            : 'Instant Hybrid'}{' '}
                          ({latestStudentMsg.grade.latencyMs} ms): {latestStudentMsg.grade.verdict}
                        </span>
                        {showNeuralTrace ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                      </button>
                    )}
                  </div>

                  <div className="feedback-body">
                    {renderFormattedText(latestTutorMsg.text)}
                  </div>

                  {showNeuralTrace && latestStudentMsg?.grade && (
                    <div className="trace-details">
                      <div className="trace-meta mono">
                        Specificity: {Math.round(latestStudentMsg.grade.specificityScore * 100)}%
                        {latestStudentMsg.grade.modelMeta
                          ? ` | ${latestStudentMsg.grade.modelMeta}`
                          : ''}
                      </div>
                      {latestStudentMsg.grade.atomScores.map((atom) => (
                        <div
                          key={atom.id}
                          className={`trace-atom ${atom.matched ? 'matched' : 'missed'}`}
                        >
                          <span className="mono">
                            {atom.matched ? '[match]' : '[gap]'}
                          </span>
                          <span>{atom.label}</span>
                          <span className="mono">
                            {Math.round(atom.score * 100)}%
                            {atom.contradiction && atom.contradiction >= 0.45
                              ? ` (contra ${Math.round(atom.contradiction * 100)}%)`
                              : ''}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* INTERACTIVE RESPONSE CONTROLS */}
              <div className="response-area">
                {session.awaitingDevilsAdvocate && card.devilsAdvocate ? (
                  <div className="devils-advocate-box">
                    <div className="da-heading">
                      <ShieldAlert size={17} />
                      <span>Defend your answer under pressure</span>
                    </div>
                    <div className="option-list">
                      {card.devilsAdvocate.options.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          className="option-row-btn"
                          onClick={() => handleDevilsAdvocateChoice(opt.id)}
                        >
                          {renderFormattedText(opt.label)}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : session.awaitingDisambiguation && card.disambiguationOptions ? (
                  <div className="disambiguation-box">
                    <div className="da-heading">
                      <HelpCircle size={17} />
                      <span>Clarify your reasoning</span>
                    </div>
                    <div className="option-list">
                      {card.disambiguationOptions.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          className="option-row-btn"
                          onClick={() => handleDisambiguationChoice(opt.id)}
                        >
                          {renderFormattedText(opt.label)}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : card.kind === 'predict' && card.predictOptions ? (
                  <div className="option-list" role="group" aria-label="Prediction options">
                    {card.predictOptions.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        className="option-row-btn"
                        onClick={() => handlePredictChoice(opt.id)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                ) : card.kind === 'find_flaw' && card.flawLines ? (
                  <div className="flaw-editor" role="group" aria-label="Click the buggy SQL line">
                    <div className="mini-table-caption">
                      Click the exact line containing the flaw
                    </div>
                    {card.flawLines.map((line) => (
                      <button
                        key={line.lineNumber}
                        type="button"
                        className="flaw-line-btn mono"
                        onClick={() => handleFlawLineClick(line.lineNumber)}
                      >
                        <span className="line-num">{line.lineNumber}</span>
                        <span className="flaw-line-code">
                          <HighlightedSql code={line.code} />
                        </span>
                      </button>
                    ))}
                  </div>
                ) : card.kind === 'sql_write' ? (
                  <div className="sql-write-box">
                    {card.sqlChips && card.sqlChips.length > 0 && (
                      <div className="mobile-chip-helper">
                        <span className="chip-helper-label">Quick-insert SQL clauses</span>
                        <div className="preset-strip">
                          {card.sqlChips.map((chip) => (
                            <button
                              key={chip}
                              type="button"
                              className="chip-action mono"
                              onClick={() => appendSqlChip(chip)}
                            >
                              + {chip}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <SqlCodeEditor
                      id="lesson-sql-editor"
                      value={sqlInput}
                      onChange={setSqlInput}
                      onRunShortcut={() => void handleSqlSubmit()}
                      rows={6}
                      ariaLabel="Write your SQL solution"
                    />

                    <div className="editor-actions">
                      <button
                        type="button"
                        className="text-link-btn"
                        onClick={() => setSqlInput(card.starterSql ?? '')}
                      >
                        <RotateCcw size={14} />
                        <span>Reset query</span>
                      </button>
                      <div className="editor-btn-pair">
                        <button
                          type="button"
                          className="secondary-btn"
                          onClick={() => void handleSqlPreview()}
                          disabled={isEvaluating}
                        >
                          <span>Run preview</span>
                        </button>
                        <button
                          id="lesson-run-sql-btn"
                          type="button"
                          className="primary-btn"
                          onClick={() => void handleSqlSubmit()}
                          disabled={isEvaluating}
                        >
                          <Play size={15} />
                          <span>{isEvaluating ? 'Checking...' : 'Submit SQL'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <form className="explain-form" onSubmit={(e) => void handleExplainSubmit(e)}>
                    <label htmlFor="socratic-answer-input" className="sr-only">
                      Explain your reasoning in English, Hinglish, or Tanglish
                    </label>
                    <textarea
                      id="socratic-answer-input"
                      className="explain-textarea"
                      rows={3}
                      placeholder="Explain in English, Hinglish, or Tanglish (graded locally on CPU in < 25 ms)..."
                      value={explainInput}
                      onChange={(e) => setExplainInput(e.target.value)}
                      onKeyDown={(e) => {
                        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                          e.preventDefault()
                          void handleExplainSubmit(e)
                        }
                      }}
                    />
                    <div className="editor-actions">
                      <span className="shortcut-hint">
                        Attempt {session.attemptCount + 1} of 3 before direct reveal
                      </span>
                      <button
                        id="submit-reasoning-btn"
                        type="submit"
                        className="primary-btn"
                        disabled={isEvaluating || !explainInput.trim()}
                      >
                        <span>{isEvaluating ? 'Grading...' : 'Submit reasoning'}</span>
                        <CornerDownLeft size={15} />
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {session.phase !== 'diagnostic' && (
                <div className="session-utility-bar">
                  <div className="utility-left">
                    <span className="utility-label">Difficulty</span>
                    <div className="segmented-control compact-seg" role="radiogroup">
                      {(['easier', 'standard', 'harder'] as const).map((d) => (
                        <button
                          key={d}
                          type="button"
                          className={session.difficulty === d ? 'seg-btn active' : 'seg-btn'}
                          onClick={() => onChangeDifficulty(d)}
                        >
                          {d[0].toUpperCase() + d.slice(1)}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    className="text-link-btn"
                    onClick={onJustTellMe}
                  >
                    Just tell me
                  </button>
                </div>
              )}
            </div>
          )}
        </section>

        {/* RIGHT COLUMN: 3-Tab Studio Context Panel (Visual Lab | Live Tables | Output Diff) */}
        <aside className="visualizer-column" aria-label="Interactive SQL visual and database inspector">
          <div className="studio-right-tabs">
            <div className="segmented-control" role="tablist" aria-label="Studio panel tabs">
              <button
                type="button"
                role="tab"
                aria-selected={rightTab === 'visual'}
                className={rightTab === 'visual' ? 'seg-btn active' : 'seg-btn'}
                onClick={() => setRightTab('visual')}
              >
                Visual Lab
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={rightTab === 'tables'}
                className={rightTab === 'tables' ? 'seg-btn active' : 'seg-btn'}
                onClick={() => setRightTab('tables')}
              >
                Live Tables
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={rightTab === 'output'}
                className={rightTab === 'output' ? 'seg-btn active' : 'seg-btn'}
                onClick={() => setRightTab('output')}
              >
                Output Diff
              </button>
            </div>
          </div>
          {renderRightStudioContent()}
        </aside>
      </div>
    </div>
  )
}
