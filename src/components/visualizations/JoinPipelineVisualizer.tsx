import { useMemo, useState } from 'react'

interface JoinPipelineVisualizerProps {
  preset?: string
}

interface CustomerRow {
  id: number
  name: string
  city: string
}

interface OrderRow {
  order_id: number
  customer_id: number
  amount: number
  status: string | null
}

const CUSTOMERS: CustomerRow[] = [
  { id: 1, name: 'Aarav', city: 'Bengaluru' },
  { id: 2, name: 'Priya', city: 'Mumbai' },
  { id: 3, name: 'Rohan', city: 'Bengaluru' },
  { id: 4, name: 'Kavya', city: 'Delhi' },
  { id: 5, name: 'Vikram', city: 'Mumbai' },
  { id: 6, name: 'Meera', city: 'Pune' },
]

const ORDERS: OrderRow[] = [
  { order_id: 101, customer_id: 1, amount: 1200, status: 'paid' },
  { order_id: 102, customer_id: 1, amount: 800, status: 'paid' },
  { order_id: 103, customer_id: 2, amount: 1500, status: 'paid' },
  { order_id: 104, customer_id: 2, amount: 600, status: 'refunded' },
  { order_id: 105, customer_id: 3, amount: 900, status: null },
  { order_id: 106, customer_id: 5, amount: 1200, status: 'paid' },
  { order_id: 107, customer_id: 6, amount: 1500, status: 'paid' },
  { order_id: 108, customer_id: 6, amount: 400, status: 'pending' },
]

const ORDER_101_ITEMS = [
  { item_id: 1, order_id: 101, product: 'Mechanical Keyboard', qty: 1, price: 800 },
  { item_id: 2, order_id: 101, product: 'USB-C Hub', qty: 1, price: 400 },
]

type JoinMode = 'LEFT' | 'INNER'
type FilterMode = 'WHERE' | 'ON' | 'NONE'
type Stage = 'FROM' | 'JOIN' | 'WHERE' | 'SELECT'

export function JoinPipelineVisualizer({ preset }: JoinPipelineVisualizerProps) {
  const isFanoutDefault = preset === 'fanout_demo'
  const [viewMode, setViewMode] = useState<'join_filter' | 'fanout'>(
    isFanoutDefault ? 'fanout' : 'join_filter',
  )
  const [joinMode, setJoinMode] = useState<JoinMode>('LEFT')
  const [filterMode, setFilterMode] = useState<FilterMode>(
    preset === 'left_on_fix' ? 'ON' : 'WHERE',
  )
  const [stage, setStage] = useState<Stage>('WHERE')
  const [hoveredCustomerId, setHoveredCustomerId] = useState<number | null>(4)

  const joinedRows = useMemo(() => {
    const rows: {
      key: string
      customer: CustomerRow
      order: OrderRow | null
      droppedByWhere: boolean
      reason: string
    }[] = []

    for (const c of CUSTOMERS) {
      const matchingOrders = ORDERS.filter((o) => {
        if (o.customer_id !== c.id) return false
        if (filterMode === 'ON') return o.status === 'paid'
        return true
      })

      if (matchingOrders.length === 0) {
        if (joinMode === 'LEFT') {
          const droppedByWhere = filterMode === 'WHERE'
          rows.push({
            key: `c${c.id}-null`,
            customer: c,
            order: null,
            droppedByWhere,
            reason: droppedByWhere
              ? "o.status is NULL -> NULL = 'paid' is UNKNOWN (dropped by WHERE)"
              : 'Preserved by LEFT JOIN with NULL order columns',
          })
        }
      } else {
        for (const o of matchingOrders) {
          const droppedByWhere = filterMode === 'WHERE' && o.status !== 'paid'
          rows.push({
            key: `c${c.id}-o${o.order_id}`,
            customer: c,
            order: o,
            droppedByWhere,
            reason: droppedByWhere
              ? o.status === null
                ? "o.status is NULL -> NULL = 'paid' is UNKNOWN"
                : `o.status = '${o.status}' != 'paid' -> FALSE`
              : "Matches o.status = 'paid'",
          })
        }
      }
    }
    return rows
  }, [joinMode, filterMode])

  const survivingRows = joinedRows.filter((r) => !r.droppedByWhere)
  const droppedRows = joinedRows.filter((r) => r.droppedByWhere)

  const liveSql =
    filterMode === 'ON'
      ? `SELECT c.name, o.order_id, o.status\nFROM customers c\n${joinMode} JOIN orders o\n  ON c.customer_id = o.customer_id\n  AND o.status = 'paid';`
      : filterMode === 'WHERE'
        ? `SELECT c.name, o.order_id, o.status\nFROM customers c\n${joinMode} JOIN orders o\n  ON c.customer_id = o.customer_id\nWHERE o.status = 'paid';`
        : `SELECT c.name, o.order_id, o.status\nFROM customers c\n${joinMode} JOIN orders o\n  ON c.customer_id = o.customer_id;`

  const stages: Stage[] = ['FROM', 'JOIN', 'WHERE', 'SELECT']

  return (
    <div className="viz-card">
      <div className="viz-header">
        <div>
          <h3 className="viz-title">Interactive Join Pipeline</h3>
          <p className="viz-subtitle">
            Toggle join type, filter placement, and execution stage to trace every row.
          </p>
        </div>
        <div className="segmented-control" role="tablist" aria-label="Join visualizer mode">
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'join_filter'}
            className={viewMode === 'join_filter' ? 'seg-btn active' : 'seg-btn'}
            onClick={() => setViewMode('join_filter')}
          >
            ON vs WHERE
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'fanout'}
            className={viewMode === 'fanout' ? 'seg-btn active' : 'seg-btn'}
            onClick={() => setViewMode('fanout')}
          >
            1-to-Many Fan-Out
          </button>
        </div>
      </div>

      {viewMode === 'fanout' ? (
        <div className="fanout-stage">
          <div className="fanout-grid">
            <div className="mini-table-block">
              <div className="mini-table-caption">orders (1 row for #101)</div>
              <div className="fanout-row source">
                <span className="mono">#101</span>
                <span>Aarav</span>
                <span className="mono amount-highlight">amount: 1200</span>
              </div>
            </div>

            <svg
              className="fanout-svg"
              viewBox="0 0 120 110"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path
                d="M 4 55 C 58 55, 62 28, 116 28"
                fill="none"
                stroke="var(--accent)"
                strokeWidth="2.5"
              />
              <path
                d="M 4 55 C 58 55, 62 82, 116 82"
                fill="none"
                stroke="var(--danger)"
                strokeWidth="2.5"
                strokeDasharray="5 4"
              />
              <circle cx="4" cy="55" r="4" fill="var(--accent)" />
              <circle cx="116" cy="28" r="4" fill="var(--accent)" />
              <circle cx="116" cy="82" r="4" fill="var(--danger)" />
            </svg>

            <div className="mini-table-block">
              <div className="mini-table-caption">order_items (2 rows for #101)</div>
              {ORDER_101_ITEMS.map((item) => (
                <div key={item.item_id} className="fanout-row child">
                  <span className="mono">#{item.order_id}</span>
                  <span>{item.product}</span>
                  <span className="mono">{item.price}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="fanout-result-panel">
            <div className="mini-table-caption">
              Joined intermediate rows before GROUP BY (notice o.amount duplicated)
            </div>
            <table className="viz-table">
              <thead>
                <tr>
                  <th>order_id</th>
                  <th>o.amount (parent)</th>
                  <th>oi.product (child)</th>
                  <th>oi.unit_price</th>
                </tr>
              </thead>
              <tbody>
                {ORDER_101_ITEMS.map((item) => (
                  <tr key={item.item_id}>
                    <td className="mono">101</td>
                    <td className="mono cell-danger">1200</td>
                    <td>{item.product}</td>
                    <td className="mono cell-ok">{item.price}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="fanout-compare">
              <div className="compare-box danger">
                <div className="compare-label">SUM(o.amount)</div>
                <div className="compare-val mono">2400 (double-counted)</div>
              </div>
              <div className="compare-box ok">
                <div className="compare-label">SUM(oi.qty * oi.unit_price)</div>
                <div className="compare-val mono">1200 (exact order total)</div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="viz-controls-row">
            <div className="control-group">
              <span className="control-label">Join type</span>
              <div className="segmented-control">
                <button
                  type="button"
                  className={joinMode === 'LEFT' ? 'seg-btn active' : 'seg-btn'}
                  onClick={() => setJoinMode('LEFT')}
                >
                  LEFT JOIN
                </button>
                <button
                  type="button"
                  className={joinMode === 'INNER' ? 'seg-btn active' : 'seg-btn'}
                  onClick={() => setJoinMode('INNER')}
                >
                  INNER JOIN
                </button>
              </div>
            </div>

            <div className="control-group">
              <span className="control-label">Paid filter</span>
              <div className="segmented-control">
                <button
                  type="button"
                  className={filterMode === 'WHERE' ? 'seg-btn active' : 'seg-btn'}
                  onClick={() => setFilterMode('WHERE')}
                >
                  In WHERE
                </button>
                <button
                  type="button"
                  className={filterMode === 'ON' ? 'seg-btn active' : 'seg-btn'}
                  onClick={() => setFilterMode('ON')}
                >
                  In ON
                </button>
                <button
                  type="button"
                  className={filterMode === 'NONE' ? 'seg-btn active' : 'seg-btn'}
                  onClick={() => setFilterMode('NONE')}
                >
                  None
                </button>
              </div>
            </div>
          </div>

          <pre className="viz-sql-preview mono">{liveSql}</pre>

          <div className="pipeline-stepper" role="tablist" aria-label="Execution stages">
            {stages.map((st, idx) => {
              const count =
                st === 'FROM'
                  ? CUSTOMERS.length
                  : st === 'JOIN'
                    ? joinedRows.length
                    : survivingRows.length
              return (
                <button
                  key={st}
                  type="button"
                  role="tab"
                  aria-selected={stage === st}
                  className={stage === st ? 'stage-pill active' : 'stage-pill'}
                  onClick={() => setStage(st)}
                >
                  <span className="stage-num">{idx + 1}</span>
                  <span className="stage-name mono">{st}</span>
                  <span className="stage-count">{count} rows</span>
                </button>
              )
            })}
          </div>

          {/* Animated SVG Row-Matching Diagram */}
          <div className="join-svg-diagram">
            <div className="diagram-col">
              <div className="mini-table-caption">customers (left)</div>
              {CUSTOMERS.map((c) => {
                const isHovered = hoveredCustomerId === c.id
                const isKavya = c.id === 4
                return (
                  <div
                    key={c.id}
                    className={`node-row ${isHovered ? 'hovered' : ''} ${isKavya ? 'highlight-edge' : ''}`}
                    onMouseEnter={() => setHoveredCustomerId(c.id)}
                    onClick={() => setHoveredCustomerId(c.id)}
                  >
                    <span className="mono node-id">{c.id}</span>
                    <span className="node-name">{c.name}</span>
                    <span className="node-meta">{c.city}</span>
                  </div>
                )
              })}
            </div>

            <svg
              className="join-ribbons"
              viewBox="0 0 120 264"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              {CUSTOMERS.map((c, cIdx) => {
                const y1 = 22 + cIdx * 42
                const matched = ORDERS.map((o, oIdx) => ({ o, oIdx })).filter(
                  ({ o }) =>
                    o.customer_id === c.id &&
                    (filterMode !== 'ON' || o.status === 'paid'),
                )
                const isActive = hoveredCustomerId === c.id

                if (matched.length === 0) {
                  if (joinMode === 'LEFT') {
                    const killedInWhere =
                      stage !== 'FROM' && stage !== 'JOIN' && filterMode === 'WHERE'
                    return (
                      <g key={`null-${c.id}`}>
                        <path
                          d={`M 2 ${y1} C 48 ${y1}, 62 ${y1}, 116 ${y1}`}
                          fill="none"
                          stroke={killedInWhere ? 'var(--danger)' : 'var(--warn)'}
                          strokeWidth={isActive ? 2.8 : 1.7}
                          strokeDasharray="4 4"
                          opacity={hoveredCustomerId === null || isActive ? 0.95 : 0.25}
                        />
                        <text
                          x="60"
                          y={y1 - 5}
                          textAnchor="middle"
                          fontSize="9"
                          fontFamily="JetBrains Mono, monospace"
                          fill={killedInWhere ? 'var(--danger)' : 'var(--warn)'}
                        >
                          {killedInWhere ? 'NULL -> dropped' : 'NULL pad'}
                        </text>
                      </g>
                    )
                  }
                  return null
                }

                return matched.map(({ o, oIdx }) => {
                  const y2 = 16 + oIdx * 32
                  const killed =
                    stage !== 'FROM' &&
                    stage !== 'JOIN' &&
                    filterMode === 'WHERE' &&
                    o.status !== 'paid'
                  const stroke = killed ? 'var(--danger)' : 'var(--accent)'
                  return (
                    <path
                      key={`edge-${c.id}-${o.order_id}`}
                      d={`M 2 ${y1} C 50 ${y1}, 70 ${y2}, 118 ${y2}`}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={isActive ? 2.8 : 1.5}
                      strokeDasharray={killed ? '4 3' : isActive ? '7 4' : undefined}
                      className={isActive && !killed ? 'animated-flow-path' : undefined}
                      opacity={hoveredCustomerId === null || isActive ? 0.92 : 0.18}
                    />
                  )
                })
              })}
            </svg>

            <div className="diagram-col">
              <div className="mini-table-caption">orders (right)</div>
              {ORDERS.map((o) => {
                const isHovered = hoveredCustomerId === o.customer_id
                const excludedInOn = filterMode === 'ON' && o.status !== 'paid'
                return (
                  <div
                    key={o.order_id}
                    className={`node-row compact ${isHovered ? 'hovered' : ''} ${excludedInOn ? 'muted-row' : ''}`}
                    onMouseEnter={() => setHoveredCustomerId(o.customer_id)}
                  >
                    <span className="mono node-id">#{o.order_id}</span>
                    <span className="mono">cid:{o.customer_id}</span>
                    <span
                      className={`status-cell mono ${
                        o.status === 'paid'
                          ? 'ok'
                          : o.status === null
                            ? 'null'
                            : 'warn'
                      }`}
                    >
                      {o.status ?? 'NULL'}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Stage Output Table */}
          <div className="stage-output">
            <div className="stage-output-header">
              <span className="mini-table-caption">
                {stage === 'FROM' && 'Stage 1: Base customers table loaded (6 rows)'}
                {stage === 'JOIN' &&
                  `Stage 2: After ${joinMode} JOIN (${joinedRows.length} rows, before WHERE)`}
                {stage === 'WHERE' &&
                  `Stage 3: After WHERE (${survivingRows.length} survived, ${droppedRows.length} eliminated)`}
                {stage === 'SELECT' &&
                  `Stage 4: Final projected output (${survivingRows.length} rows)`}
              </span>
            </div>

            <div className="table-scroll">
              <table className="viz-table">
                <thead>
                  <tr>
                    <th>c.name</th>
                    <th>o.order_id</th>
                    <th>o.status</th>
                    <th>Row trace</th>
                  </tr>
                </thead>
                <tbody>
                  {(stage === 'SELECT' ? survivingRows : joinedRows).map((row) => {
                    const showDropped = stage === 'WHERE' && row.droppedByWhere
                    const isNullRow = row.order === null
                    return (
                      <tr
                        key={row.key}
                        className={
                          showDropped
                            ? 'row-dropped'
                            : isNullRow
                              ? 'row-null-pad'
                              : 'row-alive'
                        }
                      >
                        <td>{row.customer.name}</td>
                        <td className="mono">
                          {row.order ? row.order.order_id : <span className="null-val">NULL</span>}
                        </td>
                        <td className="mono">
                          {row.order ? (
                            row.order.status ?? <span className="null-val">NULL</span>
                          ) : (
                            <span className="null-val">NULL</span>
                          )}
                        </td>
                        <td className="trace-note">
                          {stage === 'JOIN' && isNullRow
                            ? 'LEFT JOIN padded unmatched row with NULL'
                            : stage === 'JOIN'
                              ? 'Joined match'
                              : row.reason}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
