import type { KeyboardEvent } from 'react'

const SQL_KEYWORDS = new Set([
  'SELECT',
  'FROM',
  'WHERE',
  'JOIN',
  'LEFT',
  'RIGHT',
  'INNER',
  'OUTER',
  'FULL',
  'CROSS',
  'ON',
  'AND',
  'OR',
  'NOT',
  'IN',
  'IS',
  'NULL',
  'AS',
  'GROUP',
  'BY',
  'HAVING',
  'ORDER',
  'ASC',
  'DESC',
  'LIMIT',
  'OFFSET',
  'DISTINCT',
  'WITH',
  'UNION',
  'ALL',
  'CASE',
  'WHEN',
  'THEN',
  'ELSE',
  'END',
  'EXISTS',
  'OVER',
  'PARTITION',
  'ROWS',
  'RANGE',
  'BETWEEN',
  'UNBOUNDED',
  'PRECEDING',
  'FOLLOWING',
  'CURRENT',
  'ROW',
  'TRUE',
  'FALSE',
  'UNKNOWN',
  'LIKE',
  'QUALIFY',
])

const SQL_FUNCTIONS = new Set([
  'COUNT',
  'SUM',
  'AVG',
  'MIN',
  'MAX',
  'COALESCE',
  'NULLIF',
  'ROUND',
  'ROW_NUMBER',
  'RANK',
  'DENSE_RANK',
  'LAG',
  'LEAD',
  'FIRST_VALUE',
  'LAST_VALUE',
  'STRFTIME',
  'YEAR',
  'LOWER',
  'UPPER',
  'LENGTH',
  'ABS',
])

interface Token {
  type: 'comment' | 'string' | 'keyword' | 'function' | 'number' | 'operator' | 'plain'
  value: string
}

export function tokenizeSql(code: string): Token[] {
  const tokens: Token[] = []
  const regex =
    /(--[^\n]*)|('(?:''|[^'])*')|(\b\d+(?:\.\d+)?\b)|(\b[A-Za-z_][A-Za-z0-9_]*\b)|(<>|!=|<=|>=|[=<>+*().,;])|(\s+|[^A-Za-z0-9_\s'<>!=+*().,;-]+)/g

  let match: RegExpExecArray | null
  while ((match = regex.exec(code)) !== null) {
    if (match[1]) {
      tokens.push({ type: 'comment', value: match[1] })
    } else if (match[2]) {
      tokens.push({ type: 'string', value: match[2] })
    } else if (match[3]) {
      tokens.push({ type: 'number', value: match[3] })
    } else if (match[4]) {
      const upper = match[4].toUpperCase()
      if (SQL_FUNCTIONS.has(upper)) {
        tokens.push({ type: 'function', value: match[4] })
      } else if (SQL_KEYWORDS.has(upper)) {
        tokens.push({ type: 'keyword', value: match[4] })
      } else {
        tokens.push({ type: 'plain', value: match[4] })
      }
    } else if (match[5]) {
      tokens.push({ type: 'operator', value: match[5] })
    } else if (match[6]) {
      tokens.push({ type: 'plain', value: match[6] })
    }
  }
  return tokens
}

export function HighlightedSql({ code }: { code: string }) {
  const tokens = tokenizeSql(code)
  return (
    <>
      {tokens.map((tok, i) =>
        tok.type === 'plain' ? (
          <span key={i}>{tok.value}</span>
        ) : (
          <span key={i} className={`sql-tok-${tok.type}`}>
            {tok.value}
          </span>
        ),
      )}
    </>
  )
}

interface SqlCodeBlockProps {
  code: string
  compact?: boolean
}

export function SqlCodeBlock({ code, compact = false }: SqlCodeBlockProps) {
  const lines = code.split('\n')
  return (
    <div className={`sql-code-frame ${compact ? 'compact' : ''}`}>
      <div className="sql-code-gutter mono" aria-hidden="true">
        {lines.map((_, i) => (
          <span key={i}>{i + 1}</span>
        ))}
      </div>
      <pre className="sql-code-pre mono">
        <HighlightedSql code={code} />
      </pre>
    </div>
  )
}

interface SqlCodeEditorProps {
  id?: string
  value: string
  onChange: (val: string) => void
  onRunShortcut?: () => void
  rows?: number
  ariaLabel?: string
}

export function SqlCodeEditor({
  id,
  value,
  onChange,
  onRunShortcut,
  rows = 6,
  ariaLabel = 'SQL editor',
}: SqlCodeEditorProps) {
  const lineCount = Math.max(rows, value.split('\n').length)

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault()
      onRunShortcut?.()
      return
    }
    if (e.key === 'Tab') {
      e.preventDefault()
      const el = e.currentTarget
      const start = el.selectionStart
      const end = el.selectionEnd
      const next = `${value.slice(0, start)}  ${value.slice(end)}`
      onChange(next)
      requestAnimationFrame(() => {
        el.selectionStart = el.selectionEnd = start + 2
      })
    }
  }

  return (
    <div className="sql-editor-shell">
      <div className="sql-editor-gutter mono" aria-hidden="true">
        {Array.from({ length: lineCount }).map((_, idx) => (
          <span key={idx}>{idx + 1}</span>
        ))}
      </div>
      <div className="sql-editor-layer">
        <pre className="sql-editor-highlight mono" aria-hidden="true">
          <HighlightedSql code={`${value}\n`} />
        </pre>
        <textarea
          id={id}
          className="sql-editor-input mono"
          rows={lineCount}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          aria-label={ariaLabel}
        />
      </div>
    </div>
  )
}
