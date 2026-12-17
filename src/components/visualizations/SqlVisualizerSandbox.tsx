import { useState } from 'react'
import { Play } from 'lucide-react'
import { SCHEMA_DOCS } from '../../data/databaseSchema'
import { runSqlQuery } from '../../engine/sqliteEngine'
import type { QueryResult } from '../../types/socratic'
import { SqlCodeEditor } from '../SqlCodeBlock'
import { ExecutionOrderVisualizer } from './ExecutionOrderVisualizer'
import { GroupWindowVisualizer } from './GroupWindowVisualizer'
import { IndexScanVisualizer } from './IndexScanVisualizer'
import { JoinPipelineVisualizer } from './JoinPipelineVisualizer'
import { NullTruthMatrix } from './NullTruthMatrix'

const SANDBOX_PRESETS = [
  {
    label: 'LEFT JOIN + ON fix',
    sql: `SELECT c.name, COUNT(o.order_id) AS paid_orders\nFROM customers c\nLEFT JOIN orders o\n  ON c.customer_id = o.customer_id\n  AND o.status = 'paid'\nGROUP BY c.customer_id, c.name\nORDER BY c.customer_id;`,
  },
  {
    label: 'NOT IN NULL trap (0 rows)',
    sql: `SELECT name\nFROM employees\nWHERE emp_id NOT IN (\n  SELECT manager_id FROM employees\n);`,
  },
  {
    label: 'Window rank with ties',
    sql: `SELECT name, dept, salary,\n  ROW_NUMBER() OVER (PARTITION BY dept ORDER BY salary DESC) AS rn,\n  RANK() OVER (PARTITION BY dept ORDER BY salary DESC) AS rnk,\n  DENSE_RANK() OVER (PARTITION BY dept ORDER BY salary DESC) AS dense_rnk\nFROM employees\nORDER BY dept, salary DESC;`,
  },
  {
    label: 'Running cumulative revenue',
    sql: `SELECT order_id, order_date, amount,\n  SUM(amount) OVER (ORDER BY order_date, order_id) AS running_total\nFROM orders\nWHERE status = 'paid'\nORDER BY order_date, order_id;`,
  },
  {
    label: 'Join fan-out trap (2400 vs 1200)',
    sql: `SELECT o.order_id,\n  SUM(o.amount) AS wrong_fanout_sum,\n  SUM(oi.qty * oi.unit_price) AS true_item_sum\nFROM orders o\nJOIN order_items oi ON o.order_id = oi.order_id\nGROUP BY o.order_id\nORDER BY o.order_id;`,
  },
]

export function SqlVisualizerSandbox() {
  const [activeViz, setActiveViz] = useState<'join' | 'null' | 'window' | 'order' | 'index'>('join')
  const [sql, setSql] = useState(SANDBOX_PRESETS[0].sql)
  const [result, setResult] = useState<QueryResult | null>(null)
  const [isRunning, setIsRunning] = useState(false)

  async function handleRun(queryToRun = sql) {
    setIsRunning(true)
    const res = await runSqlQuery(queryToRun)
    setResult(res)
    setIsRunning(false)
  }

  return (
    <section className="sandbox-page">
      <div className="skillmap-top">
        <div>
          <h1 className="page-title">SQL Visual Lab & Live SQLite Console</h1>
          <p className="page-subtitle">
            Experiment freely with interactive SQL diagrams and run real SQLite WASM queries directly in your browser.
          </p>
        </div>
        <div className="segmented-control wrap-control" role="tablist">
          <button
            type="button"
            className={activeViz === 'join' ? 'seg-btn active' : 'seg-btn'}
            onClick={() => setActiveViz('join')}
          >
            Join Pipeline
          </button>
          <button
            type="button"
            className={activeViz === 'null' ? 'seg-btn active' : 'seg-btn'}
            onClick={() => setActiveViz('null')}
          >
            NULL Truth Lab
          </button>
          <button
            type="button"
            className={activeViz === 'window' ? 'seg-btn active' : 'seg-btn'}
            onClick={() => setActiveViz('window')}
          >
            GROUP vs Window
          </button>
          <button
            type="button"
            className={activeViz === 'order' ? 'seg-btn active' : 'seg-btn'}
            onClick={() => setActiveViz('order')}
          >
            Execution Order
          </button>
          <button
            type="button"
            className={activeViz === 'index' ? 'seg-btn active' : 'seg-btn'}
            onClick={() => setActiveViz('index')}
          >
            B-Tree Index
          </button>
        </div>
      </div>

      <div className="sandbox-grid">
        <div>
          {activeViz === 'join' && <JoinPipelineVisualizer />}
          {activeViz === 'null' && <NullTruthMatrix />}
          {activeViz === 'window' && <GroupWindowVisualizer />}
          {activeViz === 'order' && <ExecutionOrderVisualizer />}
          {activeViz === 'index' && <IndexScanVisualizer />}
        </div>

        <div className="viz-card">
          <div className="viz-header">
            <div>
              <h3 className="viz-title">Live In-Browser SQLite Runner</h3>
              <p className="viz-subtitle">
                Runs offline in WebAssembly against customers, orders, order_items, and employees.
              </p>
            </div>
          </div>

          <div className="preset-strip">
            {SANDBOX_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                className="chip-action"
                onClick={() => {
                  setSql(p.sql)
                  void handleRun(p.sql)
                }}
              >
                {p.label}
              </button>
            ))}
          </div>

          <SqlCodeEditor
            id="sandbox-sql-editor"
            value={sql}
            onChange={setSql}
            onRunShortcut={() => void handleRun()}
            rows={7}
            ariaLabel="SQL query editor"
          />

          <div className="editor-actions">
            <span className="shortcut-hint">Ctrl/Cmd + Enter to execute</span>
            <button
              id="sandbox-run-btn"
              type="button"
              className="primary-btn"
              onClick={() => void handleRun()}
              disabled={isRunning}
            >
              <Play size={15} />
              <span>{isRunning ? 'Running...' : 'Run SQL'}</span>
            </button>
          </div>

          {result && (
            <div className="sandbox-result">
              {result.error ? (
                <div className="sql-error-box mono">{result.error}</div>
              ) : (
                <>
                  <div className="mini-table-caption">
                    Returned {result.rowCount} rows in {result.executionMs} ms
                  </div>
                  {result.rowCount === 0 ? (
                    <div className="empty-result-box">
                      0 rows returned (query succeeded with an empty result set).
                    </div>
                  ) : (
                    <div className="table-scroll">
                      <table className="viz-table">
                        <thead>
                          <tr>
                            {result.columns.map((c) => (
                              <th key={c} className="mono">
                                {c}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {result.rows.map((row, idx) => (
                            <tr key={idx}>
                              {row.map((cell, cIdx) => (
                                <td key={cIdx} className="mono">
                                  {cell === null ? (
                                    <span className="null-val">NULL</span>
                                  ) : (
                                    String(cell)
                                  )}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          <div className="schema-ref-section">
            <div className="mini-table-caption">Live database schema</div>
            <div className="schema-grid">
              {SCHEMA_DOCS.map((tbl) => (
                <div key={tbl.name} className="schema-item">
                  <div className="schema-name mono">{tbl.name}</div>
                  <div className="schema-cols mono">
                    {tbl.columns.map((c) => c.name).join(', ')}
                  </div>
                  <div className="schema-desc">{tbl.description}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
