import { useEffect, useState } from 'react'
import { SCHEMA_DOCS } from '../data/databaseSchema'
import { runSqlQuery } from '../engine/sqliteEngine'
import type { QueryResult } from '../types/socratic'

export function LiveTablesPanel() {
  const [selectedTable, setSelectedTable] = useState<string>('customers')
  const [preview, setPreview] = useState<QueryResult | null>(null)

  useEffect(() => {
    let active = true
    void runSqlQuery(`SELECT * FROM ${selectedTable} LIMIT 20;`).then((res) => {
      if (active) setPreview(res)
    })
    return () => {
      active = false
    }
  }, [selectedTable])

  const doc = SCHEMA_DOCS.find((d) => d.name === selectedTable) ?? SCHEMA_DOCS[0]

  return (
    <div className="live-tables-panel">
      <div className="viz-header">
        <div>
          <h3 className="viz-title">Live SQLite Database</h3>
          <p className="viz-subtitle">
            Inspect the exact tables and edge-case rows your SQL queries execute against.
          </p>
        </div>
      </div>

      <div className="segmented-control wrap-control" role="tablist" aria-label="Database tables">
        {SCHEMA_DOCS.map((tbl) => (
          <button
            key={tbl.name}
            type="button"
            role="tab"
            aria-selected={selectedTable === tbl.name}
            className={selectedTable === tbl.name ? 'seg-btn active mono' : 'seg-btn mono'}
            onClick={() => setSelectedTable(tbl.name)}
          >
            {tbl.name}
          </button>
        ))}
      </div>

      <p className="table-doc-note">{doc.description}</p>

      <div className="schema-col-list mono">
        {doc.columns.map((c) => (
          <div key={c.name} className="schema-col-row">
            <span className="col-name">{c.name}</span>
            <span className="col-type">{c.type}</span>
            {c.note && <span className="col-note">{c.note}</span>}
          </div>
        ))}
      </div>

      {preview && !preview.error && (
        <div className="table-scroll">
          <table className="viz-table">
            <thead>
              <tr>
                {preview.columns.map((col) => (
                  <th key={col} className="mono">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {preview.rows.map((row, rIdx) => (
                <tr key={rIdx}>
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
    </div>
  )
}
