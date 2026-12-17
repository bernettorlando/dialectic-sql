import { useState } from 'react'
import { Check, Share2 } from 'lucide-react'
import { LEVEL_LABELS, SUBSKILLS } from '../../data/curriculum'
import {
  getOverallMasteryPercent,
  renderAsciiSkillMap,
} from '../../engine/socraticEngine'
import type { SocraticSessionState, SubskillId } from '../../types/socratic'

interface SkillMapViewProps {
  session: SocraticSessionState
  onSelectSubskill: (id: SubskillId) => void
  onChangeTargetLevel: (target: 4 | 5) => void
}

export function SkillMapView({
  session,
  onSelectSubskill,
  onChangeTargetLevel,
}: SkillMapViewProps) {
  const [showAscii, setShowAscii] = useState(false)
  const [copiedMap, setCopiedMap] = useState(false)
  const overallPct = getOverallMasteryPercent(session.skillMap, session.targetLevel)
  const asciiText = renderAsciiSkillMap(
    session.skillMap,
    session.activeSubskill,
    session.targetLevel,
  )

  async function handleShareAscii() {
    try {
      await navigator.clipboard.writeText(
        `My Dialectic SQL Skill Map (${overallPct}% mastery, ${session.streakDays || 1}-day streak):\n\n${asciiText}`,
      )
      setCopiedMap(true)
      setTimeout(() => setCopiedMap(false), 1800)
    } catch {
      setCopiedMap(false)
    }
  }

  return (
    <section className="skillmap-page">
      <div className="skillmap-top">
        <div>
          <h1 className="page-title">SQL Mastery Skill Map</h1>
          <p className="page-subtitle">
            Levels are earned strictly through 2+ independent checks, unprompted recall, and surprise spaced review. Click any topic to focus your next drill.
          </p>
        </div>
        <div className="skillmap-actions">
          <div className="segmented-control" role="radiogroup" aria-label="Mastery target">
            <button
              type="button"
              className={session.targetLevel === 4 ? 'seg-btn active' : 'seg-btn'}
              onClick={() => onChangeTargetLevel(4)}
            >
              Target 4/5
            </button>
            <button
              type="button"
              className={session.targetLevel === 5 ? 'seg-btn active' : 'seg-btn'}
              onClick={() => onChangeTargetLevel(5)}
            >
              Target 5/5
            </button>
          </div>
          <div className="segmented-control" role="tablist" aria-label="Skill map display">
            <button
              type="button"
              className={!showAscii ? 'seg-btn active' : 'seg-btn'}
              onClick={() => setShowAscii(false)}
            >
              Visual Graph
            </button>
            <button
              type="button"
              className={showAscii ? 'seg-btn active' : 'seg-btn'}
              onClick={() => setShowAscii(true)}
            >
              ASCII Map
            </button>
          </div>
          <button
            type="button"
            className="secondary-btn"
            onClick={() => void handleShareAscii()}
          >
            {copiedMap ? <Check size={15} /> : <Share2 size={15} />}
            <span>{copiedMap ? 'Copied' : 'Share Map'}</span>
          </button>
        </div>
      </div>

      <div className="overall-mastery-strip">
        <div className="overall-label">
          <span>Overall SQL mastery</span>
          <span className="mono overall-pct">{overallPct}%</span>
        </div>
        <div className="overall-bar-track">
          <div className="overall-bar-fill" style={{ width: `${overallPct}%` }} />
        </div>
      </div>

      {showAscii ? (
        <pre className="ascii-skill-box mono">{asciiText}</pre>
      ) : (
        <div className="graph-canvas-wrap">
          <svg
            className="skill-graph-svg"
            viewBox="0 0 760 250"
            role="img"
            aria-label="Interactive SQL prerequisite dependency graph"
          >
            <defs>
              <marker
                id="arrow-dep"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#94A3B8" />
              </marker>
            </defs>

            {/* Prerequisite edges */}
            {SUBSKILLS.map((sub) =>
              sub.prerequisites.map((preId) => {
                const from = SUBSKILLS.find((s) => s.id === preId)
                if (!from) return null
                const x1 = from.graphPosition.x + 68
                const y1 = from.graphPosition.y
                const x2 = sub.graphPosition.x - 68
                const y2 = sub.graphPosition.y
                const midX = (x1 + x2) / 2
                const isLongSpan = x2 - x1 > 220
                const pathD = isLongSpan
                  ? `M ${x1} ${y1} C ${midX} ${y1 + 52}, ${midX + 35} ${y2 - 38}, ${x2} ${y2}`
                  : `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`
                const unlocked = session.skillMap[preId].level >= 2
                return (
                  <path
                    key={`${preId}-${sub.id}`}
                    d={pathD}
                    fill="none"
                    stroke={unlocked ? '#1D4ED8' : '#CBD5E1'}
                    strokeWidth={unlocked ? 2.2 : 1.6}
                    strokeDasharray={unlocked ? undefined : '5 4'}
                    markerEnd="url(#arrow-dep)"
                  />
                )
              }),
            )}

            {/* Subskill Nodes */}
            {SUBSKILLS.map((sub) => {
              const prog = session.skillMap[sub.id]
              const isActive = session.activeSubskill === sub.id
              const isMastered = prog.level >= session.targetLevel
              const fillPct = (prog.level / 5) * 100
              return (
                <g
                  key={sub.id}
                  transform={`translate(${sub.graphPosition.x - 66}, ${sub.graphPosition.y - 32})`}
                  className="graph-node-group"
                  onClick={() => onSelectSubskill(sub.id)}
                >
                  <rect
                    width="132"
                    height="64"
                    rx="10"
                    fill={isActive ? '#EFF6FF' : isMastered ? '#ECFDF5' : '#FFFFFF'}
                    stroke={
                      isActive ? '#1D4ED8' : isMastered ? '#047857' : '#CBD5E1'
                    }
                    strokeWidth={isActive ? 2.4 : 1.4}
                  />
                  <text
                    x="12"
                    y="23"
                    fontSize="12"
                    fontWeight="700"
                    fill="#0F172A"
                    fontFamily="Plus Jakarta Sans, sans-serif"
                  >
                    {sub.shortTitle}
                  </text>
                  <text
                    x="12"
                    y="40"
                    fontSize="11"
                    fill={isMastered ? '#047857' : '#475569'}
                    fontFamily="JetBrains Mono, monospace"
                  >
                    Level {prog.level}/5
                  </text>
                  <rect x="12" y="49" width="108" height="6" rx="3" fill="#E2E8F0" />
                  <rect
                    x="12"
                    y="49"
                    width={Math.round((108 * fillPct) / 100)}
                    height="6"
                    rx="3"
                    fill={isMastered ? '#047857' : '#1D4ED8'}
                  />
                </g>
              )
            })}
          </svg>
        </div>
      )}

      <div className="subskill-list">
        {SUBSKILLS.map((sub) => {
          const prog = session.skillMap[sub.id]
          const isActive = session.activeSubskill === sub.id
          return (
            <button
              key={sub.id}
              type="button"
              className={`subskill-row-btn ${isActive ? 'active' : ''}`}
              onClick={() => onSelectSubskill(sub.id)}
            >
              <div className="subskill-row-main">
                <div className="subskill-row-title">
                  {sub.title}
                  {isActive && <span className="focus-marker">Current focus</span>}
                </div>
                <p className="subskill-row-desc">{sub.summary}</p>
              </div>
              <div className="subskill-row-meter">
                <div className="meter-top mono">
                  <span>{prog.level}/5</span>
                  <span>{LEVEL_LABELS[prog.level]}</span>
                </div>
                <div className="segment-bars" aria-hidden="true">
                  {[1, 2, 3, 4, 5].map((step) => (
                    <span
                      key={step}
                      className={`seg-cell ${
                        step <= prog.level
                          ? prog.level >= session.targetLevel
                            ? 'mastered'
                            : 'filled'
                          : ''
                      }`}
                    />
                  ))}
                </div>
                <div className="meter-checks">
                  {prog.independentChecksAtLevel}/2 checks toward next level
                </div>
              </div>
            </button>
          )
        })}
      </div>
    </section>
  )
}
