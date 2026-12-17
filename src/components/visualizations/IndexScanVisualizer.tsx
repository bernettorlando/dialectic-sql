import { useState } from 'react'

type QueryPattern = 'sargable_date' | 'nonsargable_year' | 'sargable_amount' | 'nonsargable_math'

interface PatternSpec {
  id: QueryPattern
  label: string
  sql: string
  sargable: boolean
  pagesRead: number
  rowsScanned: number
  rowsMatched: number
  visitedNodes: string[]
  summary: string
}

const PATTERNS: PatternSpec[] = [
  {
    id: 'sargable_date',
    label: "order_date >= '2026-02-01'",
    sql: `SELECT order_id, amount, order_date\nFROM orders\nWHERE order_date >= '2026-02-01';`,
    sargable: true,
    pagesRead: 3,
    rowsScanned: 4,
    rowsMatched: 4,
    visitedNodes: ['root', 'right', 'leaf_feb'],
    summary:
      'Sargable range predicate: the indexed column order_date stays bare, so SQL seeks straight down the sorted B-Tree to February (3 hops instead of scanning all rows).',
  },
  {
    id: 'nonsargable_year',
    label: "STRFTIME('%m', order_date) = '02'",
    sql: `SELECT order_id, amount, order_date\nFROM orders\nWHERE STRFTIME('%m', order_date) = '02';`,
    sargable: false,
    pagesRead: 8,
    rowsScanned: 8,
    rowsMatched: 4,
    visitedNodes: ['scan_all'],
    summary:
      'Non-sargable function wrapper: the B-Tree stores raw dates, not function outputs. SQL cannot seek the tree and falls back to a full table scan across every row.',
  },
  {
    id: 'sargable_amount',
    label: 'amount > 1200',
    sql: `SELECT order_id, amount\nFROM orders\nWHERE amount > 1200;`,
    sargable: true,
    pagesRead: 2,
    rowsScanned: 2,
    rowsMatched: 2,
    visitedNodes: ['root', 'right', 'leaf_feb'],
    summary:
      'Sargable comparison: moving arithmetic to the constant side (1300 - 100 = 1200) keeps amount bare so the index jumps directly to rows above 1200.',
  },
  {
    id: 'nonsargable_math',
    label: 'amount + 100 > 1300',
    sql: `SELECT order_id, amount\nFROM orders\nWHERE amount + 100 > 1300;`,
    sargable: false,
    pagesRead: 8,
    rowsScanned: 8,
    rowsMatched: 2,
    visitedNodes: ['scan_all'],
    summary:
      'Non-sargable arithmetic on the column: adding + 100 to amount forces SQL to compute amount + 100 on every single row via a full table scan.',
  },
]

const TABLE_ROWS = [
  { id: 101, date: '2026-01-04', amount: 1200, feb: false, highAmt: false },
  { id: 102, date: '2026-01-12', amount: 800, feb: false, highAmt: false },
  { id: 103, date: '2026-01-15', amount: 1500, feb: false, highAmt: true },
  { id: 104, date: '2026-01-20', amount: 600, feb: false, highAmt: false },
  { id: 105, date: '2026-02-01', amount: 900, feb: true, highAmt: false },
  { id: 106, date: '2026-02-05', amount: 1200, feb: true, highAmt: false },
  { id: 107, date: '2026-02-11', amount: 1500, feb: true, highAmt: true },
  { id: 108, date: '2026-02-14', amount: 400, feb: true, highAmt: false },
]

export function IndexScanVisualizer({ preset }: { preset?: string }) {
  const initial: QueryPattern =
    preset === 'nonsargable_math'
      ? 'nonsargable_math'
      : preset === 'sargable_date'
        ? 'sargable_date'
        : 'nonsargable_year'
  const [patternId, setPatternId] = useState<QueryPattern>(initial)
  const active = PATTERNS.find((p) => p.id === patternId) ?? PATTERNS[0]

  const isDateMode = patternId === 'sargable_date' || patternId === 'nonsargable_year'

  return (
    <div className="viz-card">
      <div className="viz-header">
        <div>
          <h3 className="viz-title">B-Tree Index Seek vs Full Table Scan</h3>
          <p className="viz-subtitle">
            Compare sargable predicates against function or math wrappers on an indexed column.
          </p>
        </div>
      </div>

      <div className="segmented-control wrap-control" role="tablist" aria-label="Index scan predicates">
        {PATTERNS.map((p) => (
          <button
            key={p.id}
            type="button"
            role="tab"
            aria-selected={patternId === p.id}
            className={patternId === p.id ? 'seg-btn active mono' : 'seg-btn mono'}
            onClick={() => setPatternId(p.id)}
          >
            {p.label}
          </button>
        ))}
      </div>

      <pre className="viz-sql-preview mono">{active.sql}</pre>

      <div className="btree-stage">
        <svg
          className="btree-svg"
          viewBox="0 0 540 184"
          role="img"
          aria-label="B-Tree index traversal diagram"
        >
          {/* Edges from root */}
          <path
            d="M 270 46 C 270 70, 145 64, 145 86"
            fill="none"
            stroke="#CBD5E1"
            strokeWidth="2"
          />
          <path
            d="M 270 46 C 270 70, 395 64, 395 86"
            fill="none"
            stroke={active.sargable ? '#047857' : '#CBD5E1'}
            strokeWidth={active.sargable ? 3 : 2}
            className={active.sargable ? 'animated-flow-path' : undefined}
          />

          {/* Edges to leaves */}
          <path
            d="M 145 124 L 85 144"
            fill="none"
            stroke="#CBD5E1"
            strokeWidth="1.8"
          />
          <path
            d="M 145 124 L 205 144"
            fill="none"
            stroke="#CBD5E1"
            strokeWidth="1.8"
          />
          <path
            d="M 395 124 L 335 144"
            fill="none"
            stroke="#CBD5E1"
            strokeWidth="1.8"
          />
          <path
            d="M 395 124 L 455 144"
            fill="none"
            stroke={active.sargable ? '#047857' : '#CBD5E1'}
            strokeWidth={active.sargable ? 3 : 1.8}
            className={active.sargable ? 'animated-flow-path' : undefined}
          />

          {/* Root node */}
          <g transform="translate(190, 8)">
            <rect
              width="160"
              height="38"
              rx="8"
              fill={active.sargable ? '#ECFDF5' : '#F8FAFC'}
              stroke={active.sargable ? '#047857' : '#CBD5E1'}
              strokeWidth={active.sargable ? 2.2 : 1.4}
            />
            <text
              x="80"
              y="24"
              textAnchor="middle"
              fontSize="11.5"
              fontWeight="700"
              fontFamily="JetBrains Mono, monospace"
              fill={active.sargable ? '#047857' : '#64748B'}
            >
              {isDateMode ? 'Root: 2026-02-01' : 'Root: amount 1200'}
            </text>
          </g>

          {/* Left internal node */}
          <g transform="translate(75, 86)">
            <rect
              width="140"
              height="36"
              rx="8"
              fill="#F8FAFC"
              stroke="#CBD5E1"
              strokeWidth="1.4"
            />
            <text
              x="70"
              y="22"
              textAnchor="middle"
              fontSize="11"
              fontFamily="JetBrains Mono, monospace"
              fill="#64748B"
            >
              {isDateMode ? '< 2026-02-01 (skip)' : '<= 1200 (skip)'}
            </text>
          </g>

          {/* Right internal node */}
          <g transform="translate(325, 86)">
            <rect
              width="140"
              height="36"
              rx="8"
              fill={active.sargable ? '#ECFDF5' : '#F8FAFC'}
              stroke={active.sargable ? '#047857' : '#CBD5E1'}
              strokeWidth={active.sargable ? 2.2 : 1.4}
            />
            <text
              x="70"
              y="22"
              textAnchor="middle"
              fontSize="11"
              fontWeight="700"
              fontFamily="JetBrains Mono, monospace"
              fill={active.sargable ? '#047857' : '#64748B'}
            >
              {isDateMode ? '>= 2026-02-01' : '> 1200'}
            </text>
          </g>

          {/* Leaves */}
          {[
            { x: 35, label: '101, 102', hit: false },
            { x: 155, label: '103, 104', hit: false },
            { x: 285, label: '105, 106', hit: isDateMode && active.sargable },
            { x: 405, label: isDateMode ? '107, 108' : '103, 107', hit: active.sargable },
          ].map((leaf) => (
            <g key={leaf.x} transform={`translate(${leaf.x}, 144)`}>
              <rect
                width="100"
                height="32"
                rx="7"
                fill={
                  !active.sargable
                    ? '#FFF1F2'
                    : leaf.hit
                      ? '#ECFDF5'
                      : '#F8FAFC'
                }
                stroke={
                  !active.sargable
                    ? '#BE123C'
                    : leaf.hit
                      ? '#047857'
                      : '#CBD5E1'
                }
                strokeWidth={leaf.hit || !active.sargable ? 1.8 : 1.2}
              />
              <text
                x="50"
                y="20"
                textAnchor="middle"
                fontSize="11"
                fontWeight="600"
                fontFamily="JetBrains Mono, monospace"
                fill={
                  !active.sargable
                    ? '#BE123C'
                    : leaf.hit
                      ? '#047857'
                      : '#64748B'
                }
              >
                {leaf.label}
              </text>
            </g>
          ))}
        </svg>

        <div className="scan-metrics-bar">
          <div className={`scan-metric ${active.sargable ? 'ok' : 'danger'}`}>
            <span className="scan-metric-label">Execution plan</span>
            <span className="scan-metric-val mono">
              {active.sargable ? 'INDEX RANGE SCAN' : 'FULL TABLE SCAN'}
            </span>
          </div>
          <div className="scan-metric">
            <span className="scan-metric-label">Rows inspected</span>
            <span className="scan-metric-val mono">
              {active.rowsScanned} / 8 rows
            </span>
          </div>
          <div className="scan-metric">
            <span className="scan-metric-label">Complexity at 10M rows</span>
            <span className="scan-metric-val mono">
              {active.sargable ? 'O(log N) ~ 24 hops' : 'O(N) ~ 10,000,000 rows'}
            </span>
          </div>
        </div>
      </div>

      <div className="scan-row-strip">
        {TABLE_ROWS.map((r) => {
          const matched = isDateMode ? r.feb : r.highAmt
          const inspected = !active.sargable || matched
          return (
            <div
              key={r.id}
              className={`scan-pill mono ${
                matched
                  ? 'pill-matched'
                  : inspected
                    ? 'pill-wasted'
                    : 'pill-skipped'
              }`}
            >
              <span>#{r.id}</span>
              <span>{isDateMode ? r.date.slice(5) : r.amount}</span>
            </div>
          )
        })}
      </div>

      <p className="viz-callout">{active.summary}</p>
    </div>
  )
}
