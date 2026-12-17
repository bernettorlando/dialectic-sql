import type { ExecutionDiffResult } from '../types/socratic'

interface OutputDiffPanelProps {
  diff: ExecutionDiffResult | null
}

export function OutputDiffPanel({ diff }: OutputDiffPanelProps) {
  if (!diff) {
    return (
      <div className="diff-empty-state">
        <h3 className="viz-title">Query Output Inspector</h3>
        <p className="viz-subtitle">
          Run your SQL query to compare your live SQLite result set side by side against the expected output shape.
        </p>
      </div>
    )
  }

  return (
    <div className="output-diff-panel">
      <div className="viz-header">
        <div>
          <h3 className="viz-title">
            {diff.isMatch ? 'Exact Output Match' : 'Result Comparison'}
          </h3>
          <p className="viz-subtitle">{diff.summary}</p>
        </div>
      </div>

      {diff.userResult.error ? (
        <div className="sql-error-box mono">{diff.userResult.error}</div>
      ) : (
        <div className="diff-tables-stack">
          <div>
            <div className="mini-table-caption">
              Your SQLite output ({diff.userResult.rowCount} rows in {diff.userResult.executionMs} ms)
            </div>
            {diff.userResult.rowCount === 0 ? (
              <div className="empty-result-box">0 rows returned.</div>
            ) : (
              <div className="table-scroll">
                <table className="viz-table">
                  <thead>
                    <tr>
                      {diff.userResult.columns.map((c) => (
                        <th key={c} className="mono">
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {diff.userResult.rows.map((row, idx) => (
                      <tr key={idx}>
                        {row.map((cell, cIdx) => (
                          <td key={cIdx} className="mono">
                            {cell === null ? <span className="null-val">NULL</span> : String(cell)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {!diff.isMatch && (
            <div>
              <div className="mini-table-caption">
                Expected output shape ({diff.expectedResult.rowCount} rows)
              </div>
              <div className="table-scroll">
                <table className="viz-table">
                  <thead>
                    <tr>
                      {diff.expectedResult.columns.map((c) => (
                        <th key={c} className="mono">
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {diff.expectedResult.rows.map((row, idx) => (
                      <tr key={idx}>
                        {row.map((cell, cIdx) => (
                          <td key={cIdx} className="mono">
                            {cell === null ? <span className="null-val">NULL</span> : String(cell)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
