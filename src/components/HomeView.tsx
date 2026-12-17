import { useState } from 'react'
import { ArrowRight, CheckCircle2, Circle, Flame } from 'lucide-react'
import {
  getDailyChallengeCard,
  LEVEL_LABELS,
  QUESTION_BANK,
  SUBSKILL_MAP,
  SUBSKILLS,
} from '../data/curriculum'
import {
  getOverallMasteryPercent,
  getTodayKey,
} from '../engine/socraticEngine'
import type { SocraticSessionState, SubskillId } from '../types/socratic'
import { SqlCodeBlock } from './SqlCodeBlock'

interface HomeViewProps {
  session: SocraticSessionState
  onStartPrimary: () => void
  onJumpToQuestion: (questionId: string) => void
  onSelectSubskill: (id: SubskillId) => void
  onOpenLab: () => void
  onOpenSkillMap: () => void
}

const DEMO_ROWS = [
  { name: 'Aarav', order: '101', status: 'paid', keptWhere: true, keptOn: true },
  { name: 'Priya', order: '103', status: 'paid', keptWhere: true, keptOn: true },
  { name: 'Rohan', order: 'NULL', status: 'NULL', keptWhere: false, keptOn: true },
  { name: 'Kavya', order: 'NULL', status: 'NULL', keptWhere: false, keptOn: true },
  { name: 'Vikram', order: '106', status: 'paid', keptWhere: true, keptOn: true },
  { name: 'Meera', order: '107', status: 'paid', keptWhere: true, keptOn: true },
]

export function HomeView({
  session,
  onStartPrimary,
  onJumpToQuestion,
  onSelectSubskill,
  onOpenLab,
  onOpenSkillMap,
}: HomeViewProps) {
  const [demoMode, setDemoMode] = useState<'WHERE' | 'ON'>('WHERE')
  const [expandedModule, setExpandedModule] = useState<SubskillId>('joins')

  const isReturning = session.phase !== 'diagnostic' || session.turnCount > 0
  const overallPct = getOverallMasteryPercent(session.skillMap, session.targetLevel)
  const dailyCard = getDailyChallengeCard(getTodayKey())
  const dailyDone = session.skillMap[dailyCard.subskill].completedQuestionIds.includes(
    dailyCard.id,
  )

  const demoSql =
    demoMode === 'WHERE'
      ? `SELECT c.name, o.order_id, o.status\nFROM customers c\nLEFT JOIN orders o\n  ON c.customer_id = o.customer_id\nWHERE o.status = 'paid';`
      : `SELECT c.name, o.order_id, o.status\nFROM customers c\nLEFT JOIN orders o\n  ON c.customer_id = o.customer_id\n  AND o.status = 'paid';`

  return (
    <div className="home-page">
      {/* HERO: Centered Architectural Headline + Live Interactive SQL Preview Stage */}
      <section className="hero-stage">
        <div className="hero-copy">
          <h1 className="hero-h1">Master SQL by thinking, not memorizing.</h1>
          <p className="hero-subtitle">
            A strict Socratic SQL tutor with live SQLite execution, interactive query visualizers, and offline English, Hinglish, and Tanglish grading.
          </p>
          <div className="hero-cta-wrap">
            <button
              id="hero-primary-cta"
              type="button"
              className="primary-btn hero-cta"
              onClick={onStartPrimary}
            >
              <span>
                {isReturning
                  ? `Continue learning (${overallPct}% mastery)`
                  : 'Start 2-minute diagnostic'}
              </span>
              <ArrowRight size={17} />
            </button>
          </div>
        </div>

        {/* Wide Interactive Preview Workbench Right Above the Fold */}
        <div className="hero-workbench">
          <div className="workbench-topbar">
            <div className="workbench-heading">
              Try a live SQL trap: why did Kavya disappear from a LEFT JOIN?
            </div>
            <div className="segmented-control" role="tablist" aria-label="Filter placement demo">
              <button
                type="button"
                role="tab"
                aria-selected={demoMode === 'WHERE'}
                className={demoMode === 'WHERE' ? 'seg-btn active' : 'seg-btn'}
                onClick={() => setDemoMode('WHERE')}
              >
                Filter in WHERE
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={demoMode === 'ON'}
                className={demoMode === 'ON' ? 'seg-btn active' : 'seg-btn'}
                onClick={() => setDemoMode('ON')}
              >
                Filter in ON
              </button>
            </div>
          </div>

          <div className="workbench-body">
            <div className="workbench-code-pane">
              <SqlCodeBlock code={demoSql} />
              <p className="workbench-caption">
                {demoMode === 'WHERE'
                  ? "WHERE runs after LEFT JOIN. For Kavya and Rohan, o.status is NULL, so NULL = 'paid' evaluates to UNKNOWN and drops them."
                  : "Moving AND o.status = 'paid' into ON filters orders during matching while LEFT JOIN preserves every customer."}
              </p>
            </div>

            <div className="workbench-rows-pane">
              <div className="table-scroll">
                <table className="viz-table">
                  <thead>
                    <tr>
                      <th>c.name</th>
                      <th>o.order_id</th>
                      <th>o.status</th>
                      <th>Result</th>
                    </tr>
                  </thead>
                  <tbody>
                    {DEMO_ROWS.map((row) => {
                      const alive = demoMode === 'WHERE' ? row.keptWhere : row.keptOn
                      const isNull = row.order === 'NULL'
                      return (
                        <tr
                          key={row.name}
                          className={
                            !alive
                              ? 'row-dropped'
                              : isNull
                                ? 'row-null-pad'
                                : 'row-alive'
                          }
                        >
                          <td>{row.name}</td>
                          <td className="mono">
                            {isNull ? <span className="null-val">NULL</span> : row.order}
                          </td>
                          <td className="mono">
                            {isNull ? <span className="null-val">NULL</span> : row.status}
                          </td>
                          <td className="trace-note mono">
                            {!alive
                              ? 'Dropped by WHERE'
                              : isNull
                                ? 'Preserved (0 paid)'
                                : 'Matched'}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* DAILY INTERVIEW DRILL STRIP */}
      <section className="daily-band" aria-label="Daily SQL interview drill">
        <div className="daily-left">
          <div className="daily-meta">
            <Flame size={16} />
            <span>
              Daily interview drill ({session.streakDays ?? 1}-day streak, {session.totalSolved ?? 0} drills solved)
            </span>
          </div>
          <h2 className="section-h2">{dailyCard.title}</h2>
          <p className="section-body">
            {SUBSKILL_MAP[dailyCard.subskill].title}: {dailyCard.prompt.slice(0, 145)}
            {dailyCard.prompt.length > 145 ? '...' : ''}
          </p>
        </div>
        <div className="daily-right">
          <button
            id="daily-drill-cta"
            type="button"
            className="primary-btn"
            onClick={() => onJumpToQuestion(dailyCard.id)}
          >
            <span>{dailyDone ? 'Replay today\'s drill' : 'Solve today\'s drill'}</span>
            <ArrowRight size={16} />
          </button>
        </div>
      </section>

      {/* FULL 6-MODULE CURRICULUM SYLLABUS */}
      <section className="curriculum-section" aria-label="SQL course curriculum">
        <div className="section-header-row">
          <div>
            <h2 className="section-h2">Complete 6-Module SQL Curriculum</h2>
            <p className="section-body">
              {QUESTION_BANK.length} interactive Socratic drills and live SQLite coding challenges, from three-valued NULL logic to window functions and B-Tree index sargability.
            </p>
          </div>
          <button type="button" className="secondary-btn" onClick={onOpenSkillMap}>
            Open Skill Graph
          </button>
        </div>

        <div className="syllabus-list">
          {SUBSKILLS.map((sub) => {
            const prog = session.skillMap[sub.id]
            const lessons = QUESTION_BANK.filter((q) => q.subskill === sub.id)
            const doneCount = lessons.filter((l) =>
              prog.completedQuestionIds.includes(l.id),
            ).length
            const isOpen = expandedModule === sub.id
            return (
              <div key={sub.id} className="syllabus-module">
                <button
                  type="button"
                  className={`syllabus-module-head ${isOpen ? 'open' : ''}`}
                  onClick={() =>
                    setExpandedModule(isOpen ? sub.id : sub.id)
                  }
                  aria-expanded={isOpen}
                >
                  <div className="syllabus-head-main">
                    <div className="syllabus-title">{sub.title}</div>
                    <p className="syllabus-desc">{sub.summary}</p>
                  </div>
                  <div className="syllabus-head-meta">
                    <span className="mono syllabus-progress">
                      Level {prog.level}/5 ({LEVEL_LABELS[prog.level]})
                    </span>
                    <span className="syllabus-count">
                      {doneCount}/{lessons.length} drills completed
                    </span>
                  </div>
                </button>

                {isOpen && (
                  <div className="syllabus-lessons">
                    {lessons.map((lesson) => {
                      const completed = prog.completedQuestionIds.includes(lesson.id)
                      const kindLabel =
                        lesson.kind === 'sql_write'
                          ? 'Live SQLite coding'
                          : lesson.kind === 'explain'
                            ? 'Socratic reasoning'
                            : lesson.kind === 'find_flaw'
                              ? 'Find the bug'
                              : 'Predict output'
                      return (
                        <button
                          key={lesson.id}
                          type="button"
                          className="syllabus-lesson-row"
                          onClick={() => onJumpToQuestion(lesson.id)}
                        >
                          <span className={`lesson-check ${completed ? 'done' : ''}`}>
                            {completed ? <CheckCircle2 size={17} /> : <Circle size={17} />}
                          </span>
                          <span className="lesson-name">{lesson.title}</span>
                          <span className="lesson-kind">{kindLabel}</span>
                          <span className="lesson-lvl mono">L{lesson.levelTarget}</span>
                        </button>
                      )
                    })}
                    <div className="syllabus-module-footer">
                      <button
                        type="button"
                        className="text-link-btn"
                        onClick={() => onSelectSubskill(sub.id)}
                      >
                        Start adaptive drill on {sub.shortTitle}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </section>

      {/* EDITORIAL ARCHITECTURE SPLIT */}
      <section className="method-section" aria-label="How Dialectic teaches">
        <div className="method-col">
          <h2 className="section-h2">Strict Socratic mastery, zero passive lectures</h2>
          <p className="section-body">
            Dialectic asks one focused question at a time. Wrong answers trigger narrower counterexample probes instead of spoilers. Correct answers face Devil's Advocate pushback, and earlier topics return as surprise spaced reviews.
          </p>
        </div>
        <div className="method-col">
          <h2 className="section-h2">Runs offline on modest laptops and phones</h2>
          <p className="section-body">
            Your SQL executes in local SQLite WebAssembly and your written explanations are graded by a custom 448 KB ONNX neural encoder running on CPU in under 25 ms, supporting English, Hinglish, and Tanglish with zero API fees.
          </p>
          <button type="button" className="text-link-btn" onClick={onOpenLab}>
            Explore the interactive SQL Lab
          </button>
        </div>
      </section>

      <footer className="site-footer">
        <div className="footer-left">
          <span className="footer-brand">Dialectic</span>
          <span className="footer-note">
            Free, offline-capable Socratic SQL mastery. Zero accounts, zero tracking.
          </span>
        </div>
        <div className="footer-links">
          <button type="button" className="text-link-btn" onClick={onStartPrimary}>
            Learn
          </button>
          <button type="button" className="text-link-btn" onClick={onOpenSkillMap}>
            Skill Map
          </button>
          <button type="button" className="text-link-btn" onClick={onOpenLab}>
            SQL Lab
          </button>
        </div>
      </footer>
    </div>
  )
}
