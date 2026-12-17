import initSqlJs, { type Database } from 'sql.js'
import { DATABASE_SEED_SQL } from '../data/databaseSchema'
import type {
  ExecutionDiffResult,
  ExecutionDiffSignature,
  QueryResult,
} from '../types/socratic'

let dbPromise: Promise<Database> | null = null

export async function getDatabase(): Promise<Database> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const SQL = await initSqlJs({
        locateFile: () => '/sql-wasm.wasm',
      })
      const db = new SQL.Database()
      db.run(DATABASE_SEED_SQL)
      return db
    })()
  }
  return dbPromise
}

export async function runSqlQuery(sql: string): Promise<QueryResult> {
  const trimmed = sql.trim()
  if (!trimmed) {
    return {
      columns: [],
      rows: [],
      rowCount: 0,
      executionMs: 0,
      error: 'Write a SELECT query before running.',
    }
  }

  // Prevent destructive mutations on the shared in-memory DB
  if (/^\s*(drop|delete|update|insert|alter|create|replace)\b/i.test(trimmed)) {
    return {
      columns: [],
      rows: [],
      rowCount: 0,
      executionMs: 0,
      error: 'This sandbox runs read-only SELECT and WITH queries.',
    }
  }

  const db = await getDatabase()
  const start = performance.now()
  try {
    const results = db.exec(trimmed)
    const executionMs = Math.max(0.1, Number((performance.now() - start).toFixed(1)))
    if (results.length === 0) {
      return {
        columns: [],
        rows: [],
        rowCount: 0,
        executionMs,
      }
    }
    const first = results[0]
    const rows = first.values.map((row) =>
      row.map((cell) => {
        if (cell === null || cell === undefined) return null
        if (typeof cell === 'number' || typeof cell === 'string') return cell
        return String(cell)
      }),
    )
    return {
      columns: first.columns,
      rows,
      rowCount: rows.length,
      executionMs,
    }
  } catch (err) {
    const executionMs = Math.max(0.1, Number((performance.now() - start).toFixed(1)))
    return {
      columns: [],
      rows: [],
      rowCount: 0,
      executionMs,
      error: err instanceof Error ? err.message : String(err),
    }
  }
}

function normalizeCell(val: string | number | null): string {
  if (val === null || val === undefined) return 'NULL'
  if (typeof val === 'number') return Number.isInteger(val) ? String(val) : val.toFixed(2)
  return String(val).trim()
}

function rowToKey(row: (string | number | null)[]): string {
  return row.map(normalizeCell).join(' | ')
}

function rowToRecord(
  columns: string[],
  row: (string | number | null)[],
): Record<string, string | number | null> {
  const out: Record<string, string | number | null> = {}
  columns.forEach((c, idx) => {
    out[c] = row[idx] ?? null
  })
  return out
}

export async function compareSqlQueries(
  userSql: string,
  expectedSql: string,
  orderMatters = false,
): Promise<ExecutionDiffResult> {
  const [userResult, expectedResult] = await Promise.all([
    runSqlQuery(userSql),
    runSqlQuery(expectedSql),
  ])

  if (userResult.error) {
    const isWhereAgg =
      /misuse of aggregate/i.test(userResult.error) ||
      (/where[\s\S]*(count|sum|avg|min|max)\s*\(/i.test(userSql) &&
        !/having/i.test(userSql))
    const signature: ExecutionDiffSignature = isWhereAgg
      ? 'where_aggregate_error'
      : 'syntax_error'
    return {
      isMatch: false,
      signature,
      userResult,
      expectedResult,
      summary: isWhereAgg
        ? 'SQLite rejected an aggregate function inside WHERE.'
        : `SQL error: ${userResult.error}`,
    }
  }

  // Check column count
  if (
    userResult.rowCount > 0 &&
    expectedResult.rowCount > 0 &&
    userResult.columns.length !== expectedResult.columns.length
  ) {
    return {
      isMatch: false,
      signature: 'wrong_columns',
      userResult,
      expectedResult,
      summary: `Your query returned ${userResult.columns.length} columns (${userResult.columns.join(', ')}), while the target shape has ${expectedResult.columns.length} (${expectedResult.columns.join(', ')}).`,
    }
  }

  const userKeys = userResult.rows.map(rowToKey)
  const expectedKeys = expectedResult.rows.map(rowToKey)

  const exactOrderMatch =
    userKeys.length === expectedKeys.length &&
    userKeys.every((k, i) => k === expectedKeys[i])

  const sortedUser = [...userKeys].sort()
  const sortedExpected = [...expectedKeys].sort()
  const multisetMatch =
    sortedUser.length === sortedExpected.length &&
    sortedUser.every((k, i) => k === sortedExpected[i])

  if (exactOrderMatch || (!orderMatters && multisetMatch)) {
    return {
      isMatch: true,
      signature: 'exact_match',
      userResult,
      expectedResult,
      summary: `Exact match: ${userResult.rowCount} rows in ${userResult.executionMs} ms.`,
    }
  }

  if (orderMatters && multisetMatch) {
    return {
      isMatch: false,
      signature: 'wrong_order',
      userResult,
      expectedResult,
      summary: 'Your query returned the right rows, but in a different order.',
    }
  }

  // Find missing and extra sample rows
  const userCountMap = new Map<string, number>()
  userKeys.forEach((k) => userCountMap.set(k, (userCountMap.get(k) ?? 0) + 1))
  const expectedCountMap = new Map<string, number>()
  expectedKeys.forEach((k) => expectedCountMap.set(k, (expectedCountMap.get(k) ?? 0) + 1))

  let missingSample: Record<string, string | number | null> | undefined
  for (let i = 0; i < expectedKeys.length; i++) {
    const k = expectedKeys[i]
    if ((userCountMap.get(k) ?? 0) < (expectedCountMap.get(k) ?? 0)) {
      missingSample = rowToRecord(expectedResult.columns, expectedResult.rows[i])
      break
    }
  }

  let extraSample: Record<string, string | number | null> | undefined
  for (let i = 0; i < userKeys.length; i++) {
    const k = userKeys[i]
    if ((userCountMap.get(k) ?? 0) > (expectedCountMap.get(k) ?? 0)) {
      extraSample = rowToRecord(userResult.columns, userResult.rows[i])
      break
    }
  }

  // Diagnose classic SQL structural failure signatures
  let signature: ExecutionDiffSignature = 'value_mismatch'
  if (userResult.rowCount === 0 && expectedResult.rowCount > 0) {
    if (/\bnot\s+in\s*\(/i.test(userSql)) {
      signature = 'null_not_in_trap'
    } else {
      signature = 'empty_result'
    }
  } else if (userResult.rowCount > expectedResult.rowCount) {
    // Check for join fan-out duplicates
    const uniqueUser = new Set(userKeys).size
    if (uniqueUser < userKeys.length || /\bjoin\b/i.test(userSql)) {
      signature = 'row_fanout'
    } else {
      signature = 'extra_rows'
    }
  } else if (userResult.rowCount < expectedResult.rowCount) {
    if (
      (/\bleft\s+(outer\s+)?join\b/i.test(userSql) && /\bwhere\b/i.test(userSql)) ||
      (/\bjoin\b/i.test(userSql) && !/\bleft\b/i.test(userSql))
    ) {
      signature = 'dropped_unmatched_left'
    } else {
      signature = 'missing_rows'
    }
  }

  const summary =
    signature === 'null_not_in_trap'
      ? `Returned 0 rows instead of ${expectedResult.rowCount} (NOT IN encountered a NULL in the subquery).`
      : signature === 'dropped_unmatched_left'
        ? `Returned ${userResult.rowCount} rows instead of ${expectedResult.rowCount}: unmatched rows from the left table were dropped.`
        : signature === 'row_fanout'
          ? `Returned ${userResult.rowCount} rows instead of ${expectedResult.rowCount}: rows multiplied across the join.`
          : `Returned ${userResult.rowCount} rows (expected ${expectedResult.rowCount}).`

  return {
    isMatch: false,
    signature,
    userResult,
    expectedResult,
    missingSample,
    extraSample,
    summary,
  }
}
