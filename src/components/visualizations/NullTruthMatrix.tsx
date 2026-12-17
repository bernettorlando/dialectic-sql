import { useState } from 'react'

interface NullTruthMatrixProps {
  preset?: string
}

type NullScenarioId = 'neq_paid' | 'is_null_fix' | 'not_wrap' | 'not_in_trap'

interface NullScenario {
  id: NullScenarioId
  label: string
  expression: string
  steps: { expr: string; result: 'TRUE' | 'FALSE' | 'UNKNOWN' }[]
  finalResult: 'TRUE' | 'FALSE' | 'UNKNOWN'
  summary: string
  highlightCell: { op: 'AND' | 'OR' | 'NOT'; row: string; col: string }
  sampleRows: { label: string; value: string; truth: 'TRUE' | 'FALSE' | 'UNKNOWN'; kept: boolean }[]
}

const SCENARIOS: NullScenario[] = [
  {
    id: 'neq_paid',
    label: "status != 'paid'",
    expression: "WHERE status != 'paid'",
    steps: [
      { expr: "order 104: 'refunded' != 'paid'", result: 'TRUE' },
      { expr: "order 105: NULL != 'paid'", result: 'UNKNOWN' },
      { expr: "order 108: 'pending' != 'paid'", result: 'TRUE' },
    ],
    finalResult: 'UNKNOWN',
    summary:
      "NULL means unknown. Comparing unknown to 'paid' yields UNKNOWN, and WHERE keeps only TRUE.",
    highlightCell: { op: 'NOT', row: 'UNKNOWN', col: 'NOT' },
    sampleRows: [
      { label: 'Order 101 (Aarav)', value: "'paid'", truth: 'FALSE', kept: false },
      { label: 'Order 104 (Priya)', value: "'refunded'", truth: 'TRUE', kept: true },
      { label: 'Order 105 (Rohan)', value: 'NULL', truth: 'UNKNOWN', kept: false },
      { label: 'Order 108 (Meera)', value: "'pending'", truth: 'TRUE', kept: true },
    ],
  },
  {
    id: 'is_null_fix',
    label: 'OR status IS NULL',
    expression: "WHERE status != 'paid' OR status IS NULL",
    steps: [
      { expr: "order 105: NULL != 'paid'", result: 'UNKNOWN' },
      { expr: 'order 105: NULL IS NULL', result: 'TRUE' },
      { expr: 'UNKNOWN OR TRUE', result: 'TRUE' },
    ],
    finalResult: 'TRUE',
    summary:
      'IS NULL always returns strict TRUE or FALSE. Combining UNKNOWN OR TRUE yields TRUE, rescuing order 105.',
    highlightCell: { op: 'OR', row: 'UNKNOWN', col: 'TRUE' },
    sampleRows: [
      { label: 'Order 101 (Aarav)', value: "'paid'", truth: 'FALSE', kept: false },
      { label: 'Order 104 (Priya)', value: "'refunded'", truth: 'TRUE', kept: true },
      { label: 'Order 105 (Rohan)', value: 'NULL', truth: 'TRUE', kept: true },
      { label: 'Order 108 (Meera)', value: "'pending'", truth: 'TRUE', kept: true },
    ],
  },
  {
    id: 'not_wrap',
    label: "NOT (status = 'paid')",
    expression: "WHERE NOT (status = 'paid')",
    steps: [
      { expr: "order 105: NULL = 'paid'", result: 'UNKNOWN' },
      { expr: 'NOT (UNKNOWN)', result: 'UNKNOWN' },
    ],
    finalResult: 'UNKNOWN',
    summary:
      'Flipping UNKNOWN with NOT still produces UNKNOWN. Order 105 is still silently dropped.',
    highlightCell: { op: 'NOT', row: 'UNKNOWN', col: 'NOT' },
    sampleRows: [
      { label: 'Order 101 (Aarav)', value: "'paid'", truth: 'FALSE', kept: false },
      { label: 'Order 104 (Priya)', value: "'refunded'", truth: 'TRUE', kept: true },
      { label: 'Order 105 (Rohan)', value: 'NULL', truth: 'UNKNOWN', kept: false },
      { label: 'Order 108 (Meera)', value: "'pending'", truth: 'TRUE', kept: true },
    ],
  },
  {
    id: 'not_in_trap',
    label: 'NOT IN (..., NULL)',
    expression: 'WHERE emp_id NOT IN (10, 13, NULL)',
    steps: [
      { expr: 'Dev (11): 11 != 10', result: 'TRUE' },
      { expr: 'Dev (11): 11 != 13', result: 'TRUE' },
      { expr: 'Dev (11): 11 != NULL', result: 'UNKNOWN' },
      { expr: 'TRUE AND TRUE AND UNKNOWN', result: 'UNKNOWN' },
    ],
    finalResult: 'UNKNOWN',
    summary:
      'A single NULL in a NOT IN list turns the entire AND chain into UNKNOWN for every single employee, returning 0 rows.',
    highlightCell: { op: 'AND', row: 'TRUE', col: 'UNKNOWN' },
    sampleRows: [
      { label: 'Ananya (emp_id 10)', value: '10 = 10 -> FALSE', truth: 'FALSE', kept: false },
      { label: 'Dev (emp_id 11)', value: '11 != NULL -> UNKNOWN', truth: 'UNKNOWN', kept: false },
      { label: 'Sanya (emp_id 12)', value: '12 != NULL -> UNKNOWN', truth: 'UNKNOWN', kept: false },
      { label: 'Arjun (emp_id 15)', value: '15 != NULL -> UNKNOWN', truth: 'UNKNOWN', kept: false },
    ],
  },
]

const TRUTH_VALUES = ['TRUE', 'FALSE', 'UNKNOWN'] as const

function evalAnd(a: string, b: string): 'TRUE' | 'FALSE' | 'UNKNOWN' {
  if (a === 'FALSE' || b === 'FALSE') return 'FALSE'
  if (a === 'TRUE' && b === 'TRUE') return 'TRUE'
  return 'UNKNOWN'
}

function evalOr(a: string, b: string): 'TRUE' | 'FALSE' | 'UNKNOWN' {
  if (a === 'TRUE' || b === 'TRUE') return 'TRUE'
  if (a === 'FALSE' && b === 'FALSE') return 'FALSE'
  return 'UNKNOWN'
}

export function NullTruthMatrix({ preset }: NullTruthMatrixProps) {
  const initialId: NullScenarioId =
    preset === 'is_null_fix'
      ? 'is_null_fix'
      : preset === 'not_in_trap'
        ? 'not_in_trap'
        : 'neq_paid'
  const [scenarioId, setScenarioId] = useState<NullScenarioId>(initialId)
  const [matrixOp, setMatrixOp] = useState<'AND' | 'OR'>('AND')

  const scenario = SCENARIOS.find((s) => s.id === scenarioId) ?? SCENARIOS[0]
  const activeOp: 'AND' | 'OR' =
    scenario.highlightCell.op === 'OR' ? 'OR' : scenario.highlightCell.op === 'AND' ? 'AND' : matrixOp

  return (
    <div className="viz-card">
      <div className="viz-header">
        <div>
          <h3 className="viz-title">Three-Valued NULL Truth Lab</h3>
          <p className="viz-subtitle">
            Inspect how SQL evaluates TRUE, FALSE, and UNKNOWN row by row.
          </p>
        </div>
      </div>

      <div className="segmented-control wrap-control" role="tablist" aria-label="NULL expression presets">
        {SCENARIOS.map((sc) => (
          <button
            key={sc.id}
            type="button"
            role="tab"
            aria-selected={scenario.id === sc.id}
            className={scenario.id === sc.id ? 'seg-btn active mono' : 'seg-btn mono'}
            onClick={() => {
              setScenarioId(sc.id)
              if (sc.highlightCell.op === 'AND' || sc.highlightCell.op === 'OR') {
                setMatrixOp(sc.highlightCell.op)
              }
            }}
          >
            {sc.label}
          </button>
        ))}
      </div>

      <pre className="viz-sql-preview mono">{scenario.expression}</pre>

      <div className="null-eval-steps">
        {scenario.steps.map((step, i) => (
          <div key={i} className="eval-step-row">
            <span className="mono eval-expr">{step.expr}</span>
            <span className={`truth-pill mono truth-${step.result.toLowerCase()}`}>
              {step.result}
            </span>
          </div>
        ))}
      </div>

      <p className="viz-callout">{scenario.summary}</p>

      <div className="null-split-grid">
        <div>
          <div className="matrix-header-bar">
            <span className="mini-table-caption">3-Valued Truth Table</span>
            <div className="segmented-control">
              <button
                type="button"
                className={activeOp === 'AND' ? 'seg-btn active' : 'seg-btn'}
                onClick={() => setMatrixOp('AND')}
              >
                AND
              </button>
              <button
                type="button"
                className={activeOp === 'OR' ? 'seg-btn active' : 'seg-btn'}
                onClick={() => setMatrixOp('OR')}
              >
                OR
              </button>
            </div>
          </div>
          <table className="truth-matrix mono">
            <thead>
              <tr>
                <th>{activeOp}</th>
                <th>T</th>
                <th>F</th>
                <th>U</th>
              </tr>
            </thead>
            <tbody>
              {TRUTH_VALUES.map((rowVal) => (
                <tr key={rowVal}>
                  <th>{rowVal[0]}</th>
                  {TRUTH_VALUES.map((colVal) => {
                    const out =
                      activeOp === 'AND' ? evalAnd(rowVal, colVal) : evalOr(rowVal, colVal)
                    const isHighlighted =
                      scenario.highlightCell.op === activeOp &&
                      scenario.highlightCell.row === rowVal &&
                      scenario.highlightCell.col === colVal
                    return (
                      <td
                        key={colVal}
                        className={`matrix-cell truth-${out.toLowerCase()} ${
                          isHighlighted ? 'cell-ring' : ''
                        }`}
                      >
                        {out[0]}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div>
          <div className="mini-table-caption">Effect on live rows</div>
          <div className="null-row-list">
            {scenario.sampleRows.map((r) => (
              <div
                key={r.label}
                className={`null-row-item ${r.kept ? 'kept' : 'dropped'}`}
              >
                <div>
                  <div className="null-row-name">{r.label}</div>
                  <div className="mono null-row-val">{r.value}</div>
                </div>
                <span className={`truth-pill mono truth-${r.truth.toLowerCase()}`}>
                  {r.kept ? 'KEEP' : 'DROP'}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
