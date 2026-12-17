import { useState } from 'react'

interface GroupWindowVisualizerProps {
  preset?: string
}

const EMPLOYEES = [
  { id: 10, name: 'Ananya', dept: 'Engineering', salary: 180 },
  { id: 11, name: 'Dev', dept: 'Engineering', salary: 140 },
  { id: 12, name: 'Sanya', dept: 'Engineering', salary: 140 },
  { id: 13, name: 'Kabir', dept: 'Design', salary: 120 },
  { id: 14, name: 'Neha', dept: 'Design', salary: 105 },
  { id: 15, name: 'Arjun', dept: 'Analytics', salary: 130 },
]

const DEPT_AVG: Record<string, number> = {
  Engineering: 153.3,
  Design: 112.5,
  Analytics: 130.0,
}

const ENG_TIE_SAMPLE = [
  { name: 'Ananya', salary: 180, rowNum: 1, rank: 1, denseRank: 1 },
  { name: 'Dev', salary: 140, rowNum: 2, rank: 2, denseRank: 2, tied: true },
  { name: 'Sanya', salary: 140, rowNum: 3, rank: 2, denseRank: 2, tied: true },
  { name: 'Riya (example)', salary: 120, rowNum: 4, rank: 4, denseRank: 3, afterTie: true },
]

export function GroupWindowVisualizer({ preset }: GroupWindowVisualizerProps) {
  const [lens, setLens] = useState<'grain' | 'ties'>(
    preset === 'window_ties' ? 'ties' : 'grain',
  )
  const [grainMode, setGrainMode] = useState<'GROUP_BY' | 'WINDOW'>('WINDOW')
  const [rankFn, setRankFn] = useState<'ROW_NUMBER' | 'RANK' | 'DENSE_RANK'>('DENSE_RANK')

  return (
    <div className="viz-card">
      <div className="viz-header">
        <div>
          <h3 className="viz-title">GROUP BY vs Window Lab</h3>
          <p className="viz-subtitle">
            Compare row collapse against partition preservation and tie-ranking behavior.
          </p>
        </div>
        <div className="segmented-control" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={lens === 'grain'}
            className={lens === 'grain' ? 'seg-btn active' : 'seg-btn'}
            onClick={() => setLens('grain')}
          >
            Row Grain
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={lens === 'ties'}
            className={lens === 'ties' ? 'seg-btn active' : 'seg-btn'}
            onClick={() => setLens('ties')}
          >
            Ranking Ties
          </button>
        </div>
      </div>

      {lens === 'grain' ? (
        <>
          <div className="viz-controls-row">
            <div className="segmented-control">
              <button
                type="button"
                className={grainMode === 'GROUP_BY' ? 'seg-btn active mono' : 'seg-btn mono'}
                onClick={() => setGrainMode('GROUP_BY')}
              >
                GROUP BY dept (3 rows)
              </button>
              <button
                type="button"
                className={grainMode === 'WINDOW' ? 'seg-btn active mono' : 'seg-btn mono'}
                onClick={() => setGrainMode('WINDOW')}
              >
                OVER (PARTITION BY dept) (6 rows)
              </button>
            </div>
          </div>

          <pre className="viz-sql-preview mono">
            {grainMode === 'GROUP_BY'
              ? `SELECT dept, ROUND(AVG(salary), 1) AS dept_avg\nFROM employees\nGROUP BY dept;`
              : `SELECT name, dept, salary,\n  ROUND(AVG(salary) OVER (PARTITION BY dept), 1) AS dept_avg\nFROM employees;`}
          </pre>

          {grainMode === 'GROUP_BY' ? (
            <div className="partition-buckets">
              {(['Engineering', 'Design', 'Analytics'] as const).map((dept) => {
                const members = EMPLOYEES.filter((e) => e.dept === dept)
                return (
                  <div key={dept} className={`bucket-card dept-${dept.toLowerCase()}`}>
                    <div className="bucket-top">
                      <span className="bucket-dept">{dept}</span>
                      <span className="mono bucket-meta">{members.length} rows collapsed -&gt; 1</span>
                    </div>
                    <div className="bucket-collapsed-list">
                      {members.map((m) => (
                        <span key={m.id} className="collapsed-member">
                          {m.name} ({m.salary})
                        </span>
                      ))}
                    </div>
                    <div className="bucket-output mono">
                      Output row: ({dept}, avg = {DEPT_AVG[dept]})
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="table-scroll">
              <table className="viz-table">
                <thead>
                  <tr>
                    <th>name</th>
                    <th>dept (partition)</th>
                    <th>salary</th>
                    <th>dept_avg (stamped)</th>
                  </tr>
                </thead>
                <tbody>
                  {EMPLOYEES.map((e) => (
                    <tr key={e.id} className={`row-dept-${e.dept.toLowerCase()}`}>
                      <td>{e.name}</td>
                      <td>{e.dept}</td>
                      <td className="mono">{e.salary}</td>
                      <td className="mono cell-accent">{DEPT_AVG[e.dept]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <p className="viz-callout">
            {grainMode === 'GROUP_BY'
              ? 'GROUP BY compresses 6 employee rows into 3 department summary rows. Individual names and salaries can no longer be selected directly.'
              : 'OVER (PARTITION BY dept) computes the exact same department averages while keeping every single employee row intact.'}
          </p>
        </>
      ) : (
        <>
          <div className="viz-controls-row">
            <div className="segmented-control">
              {(['ROW_NUMBER', 'RANK', 'DENSE_RANK'] as const).map((fn) => (
                <button
                  key={fn}
                  type="button"
                  className={rankFn === fn ? 'seg-btn active mono' : 'seg-btn mono'}
                  onClick={() => setRankFn(fn)}
                >
                  {fn}()
                </button>
              ))}
            </div>
          </div>

          <pre className="viz-sql-preview mono">
            {`SELECT name, salary,\n  ${rankFn}() OVER (ORDER BY salary DESC) AS rnk\nFROM engineering_team;`}
          </pre>

          <div className="tie-bars">
            {ENG_TIE_SAMPLE.map((row) => {
              const val =
                rankFn === 'ROW_NUMBER'
                  ? row.rowNum
                  : rankFn === 'RANK'
                    ? row.rank
                    : row.denseRank
              const widthPct = Math.round((row.salary / 180) * 100)
              return (
                <div
                  key={row.name}
                  className={`tie-bar-row ${row.tied ? 'is-tie' : ''} ${row.afterTie ? 'is-after-tie' : ''}`}
                >
                  <div className="tie-meta">
                    <span>{row.name}</span>
                    <span className="mono">salary {row.salary}</span>
                  </div>
                  <div className="tie-track-wrap">
                    <div className="tie-track">
                      <div className="tie-fill" style={{ width: `${widthPct}%` }} />
                    </div>
                    <span className="tie-rank-num mono">#{val}</span>
                  </div>
                </div>
              )
            })}
          </div>

          <p className="viz-callout">
            {rankFn === 'ROW_NUMBER' &&
              'ROW_NUMBER() arbitrarily breaks the 140 tie (2, 3). Filtering rn <= 2 would accidentally drop Sanya!'}
            {rankFn === 'RANK' &&
              'RANK() gives Dev and Sanya both #2, then skips #3 and jumps straight to #4 for Riya.'}
            {rankFn === 'DENSE_RANK' &&
              'DENSE_RANK() gives Dev and Sanya both #2, with zero gap before #3 for Riya.'}
          </p>
        </>
      )}
    </div>
  )
}
