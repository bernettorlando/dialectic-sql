import { useState } from 'react'

interface ExecutionStageInfo {
  step: number
  clause: string
  writtenLine: number
  rowsAfter: string
  inScope: string[]
  notYetAvailable: string[]
  note: string
}

const PIPELINE_STAGES: ExecutionStageInfo[] = [
  {
    step: 1,
    clause: 'FROM & JOIN',
    writtenLine: 2,
    rowsAfter: '9 rows',
    inScope: ['c.customer_id', 'c.city', 'o.order_id', 'o.amount', 'o.status'],
    notYetAvailable: ['total_paid', 'net_amount', 'ROW_NUMBER()'],
    note: 'SQL starts by loading base tables and combining rows across JOIN conditions.',
  },
  {
    step: 2,
    clause: 'WHERE',
    writtenLine: 4,
    rowsAfter: '5 paid rows',
    inScope: ['raw table columns (o.status, o.amount, c.city)'],
    notYetAvailable: ['SUM(o.amount)', 'SELECT aliases (net_amount)', 'Window functions'],
    note: 'Filters individual rows BEFORE grouping. Aggregates and SELECT aliases do not exist yet.',
  },
  {
    step: 3,
    clause: 'GROUP BY',
    writtenLine: 5,
    rowsAfter: '3 city buckets',
    inScope: ['c.city', 'grouped buckets for SUM / COUNT / AVG'],
    notYetAvailable: ['SELECT aliases (standard SQL)', 'Window functions'],
    note: 'Collapses surviving rows into one bucket per city (Mumbai, Bengaluru, Pune).',
  },
  {
    step: 4,
    clause: 'HAVING',
    writtenLine: 6,
    rowsAfter: '1 city (Mumbai: 2700)',
    inScope: ['c.city', 'SUM(o.amount)', 'COUNT(o.order_id)'],
    notYetAvailable: ['Window functions'],
    note: 'Filters aggregated buckets AFTER GROUP BY finishes summing each city.',
  },
  {
    step: 5,
    clause: 'SELECT & WINDOWS',
    writtenLine: 1,
    rowsAfter: '1 projected row',
    inScope: ['all expressions', 'aliases (total_paid)', 'OVER(...) window functions'],
    notYetAvailable: [],
    note: 'Computes output columns, defines SELECT aliases, and evaluates window functions.',
  },
  {
    step: 6,
    clause: 'ORDER BY & LIMIT',
    writtenLine: 7,
    rowsAfter: 'Sorted final output',
    inScope: ['total_paid (SELECT alias)', 'window results', 'output columns'],
    notYetAvailable: [],
    note: 'Runs last, which is why ORDER BY can freely reference SELECT aliases like total_paid.',
  },
]

const SAMPLE_LINES = [
  { line: 1, text: 'SELECT c.city, SUM(o.amount) AS total_paid' },
  { line: 2, text: 'FROM customers c' },
  { line: 3, text: 'JOIN orders o ON c.customer_id = o.customer_id' },
  { line: 4, text: "WHERE o.status = 'paid'" },
  { line: 5, text: 'GROUP BY c.city' },
  { line: 6, text: 'HAVING SUM(o.amount) > 2000' },
  { line: 7, text: 'ORDER BY total_paid DESC;' },
]

export function ExecutionOrderVisualizer() {
  const [activeIdx, setActiveIdx] = useState(1) // Default to WHERE (most misconceptions!)
  const active = PIPELINE_STAGES[activeIdx]

  return (
    <div className="viz-card">
      <div className="viz-header">
        <div>
          <h3 className="viz-title">SQL Logical Execution Order</h3>
          <p className="viz-subtitle">
            Click any execution step to see which line runs and which symbols exist in scope.
          </p>
        </div>
      </div>

      <div className="exec-split">
        <div>
          <div className="mini-table-caption">Written top-to-bottom</div>
          <div className="exec-code-box mono">
            {SAMPLE_LINES.map((l) => {
              const isHighlighted =
                l.line === active.writtenLine ||
                (active.step === 1 && (l.line === 2 || l.line === 3))
              return (
                <div
                  key={l.line}
                  className={`exec-code-line ${isHighlighted ? 'active-line' : ''}`}
                >
                  <span className="line-num">{l.line}</span>
                  <span>{l.text}</span>
                </div>
              )
            })}
          </div>
        </div>

        <div>
          <div className="mini-table-caption">Actual execution sequence</div>
          <div className="exec-steps-list">
            {PIPELINE_STAGES.map((st, idx) => (
              <button
                key={st.clause}
                type="button"
                className={`exec-step-btn ${idx === activeIdx ? 'active' : ''}`}
                onClick={() => setActiveIdx(idx)}
              >
                <span className="exec-step-num mono">{st.step}</span>
                <span className="exec-step-clause mono">{st.clause}</span>
                <span className="exec-step-rows">{st.rowsAfter}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="scope-panel">
        <p className="viz-callout">{active.note}</p>
        <div className="scope-columns">
          <div className="scope-box ok">
            <div className="scope-heading">Available in scope at step {active.step}</div>
            <div className="scope-items mono">{active.inScope.join(', ')}</div>
          </div>
          <div className="scope-box danger">
            <div className="scope-heading">Not yet defined (will error if referenced)</div>
            <div className="scope-items mono">
              {active.notYetAvailable.length > 0
                ? active.notYetAvailable.join(', ')
                : 'Everything is defined by this stage'}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
