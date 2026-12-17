import type { QuestionCard, SubskillId, SubskillMeta } from '../types/socratic'

export const SUBSKILLS: SubskillMeta[] = [
  {
    id: 'filtering_nulls',
    title: 'Filtering & NULL Logic',
    shortTitle: 'NULL Logic',
    summary: 'Three-valued truth (TRUE, FALSE, UNKNOWN), IS NULL, and the NOT IN trap.',
    prerequisites: [],
    visualizerMode: 'null_matrix',
    graphPosition: { x: 110, y: 120 },
  },
  {
    id: 'execution_order',
    title: 'Logical Execution Order',
    shortTitle: 'Execution Order',
    summary: 'Why SQL runs FROM, JOIN, WHERE, GROUP BY, HAVING, SELECT, ORDER BY.',
    prerequisites: ['filtering_nulls'],
    visualizerMode: 'execution_order',
    graphPosition: { x: 280, y: 58 },
  },
  {
    id: 'joins',
    title: 'JOIN Mechanics & Fan-Out',
    shortTitle: 'JOIN Mechanics',
    summary: 'INNER vs LEFT JOIN, ON vs WHERE placement, and preventing row multiplication.',
    prerequisites: ['filtering_nulls'],
    visualizerMode: 'join_pipeline',
    graphPosition: { x: 280, y: 185 },
  },
  {
    id: 'grouping',
    title: 'Grouping & Aggregation',
    shortTitle: 'GROUP & HAVING',
    summary: 'GROUP BY grain, COUNT(*) vs COUNT(col), and WHERE vs HAVING.',
    prerequisites: ['execution_order', 'joins'],
    visualizerMode: 'group_window',
    graphPosition: { x: 465, y: 120 },
  },
  {
    id: 'subqueries',
    title: 'Subqueries & EXISTS',
    shortTitle: 'Subqueries',
    summary: 'Correlated EXISTS vs NOT IN with NULLs, plus clean CTE staging.',
    prerequisites: ['joins', 'grouping'],
    visualizerMode: 'null_matrix',
    graphPosition: { x: 635, y: 65 },
  },
  {
    id: 'windows',
    title: 'Window Functions',
    shortTitle: 'Windows',
    summary: 'OVER(PARTITION BY ...), preserving row grain, and ROW_NUMBER vs RANK vs DENSE_RANK.',
    prerequisites: ['grouping'],
    visualizerMode: 'group_window',
    graphPosition: { x: 635, y: 182 },
  },
]

export const SUBSKILL_MAP: Record<SubskillId, SubskillMeta> = SUBSKILLS.reduce(
  (acc, item) => {
    acc[item.id] = item
    return acc
  },
  {} as Record<SubskillId, SubskillMeta>,
)

export const LEVEL_LABELS: Record<number, string> = {
  0: 'Unaware',
  1: 'Heard of it',
  2: 'Can follow along',
  3: 'Can do with help',
  4: 'Independent',
  5: 'Can teach & handle edge cases',
}

export const DIAGNOSTIC_QUESTIONS: QuestionCard[] = [
  {
    id: 'diag_null_1',
    subskill: 'filtering_nulls',
    levelTarget: 2,
    kind: 'predict',
    isDiagnostic: true,
    title: 'Diagnostic 1 of 4: NULL comparison',
    prompt:
      'In the orders table, there are 8 rows total: 5 paid, 1 refunded, 1 pending, and 1 row (order 105) where status is NULL. How many rows does this query return?',
    codeSnippet: `SELECT order_id, status\nFROM orders\nWHERE status != 'paid';`,
    predictOptions: [
      {
        id: 'opt_3',
        label: '3 rows (refunded, pending, and NULL)',
        isCorrect: false,
        misconceptionId: 'null_neq_true',
      },
      {
        id: 'opt_2',
        label: '2 rows (refunded and pending only)',
        isCorrect: true,
      },
      {
        id: 'opt_0',
        label: '0 rows (NULL breaks the entire query)',
        isCorrect: false,
        misconceptionId: 'null_breaks_all',
      },
      {
        id: 'opt_8',
        label: 'All 8 rows',
        isCorrect: false,
      },
    ],
    rubricAtoms: [],
    misconceptions: [],
    vagueProbe: '',
    genericProbeAttempt1: '',
    genericProbeAttempt2: '',
    directExplanation: '',
    visualizerMode: 'null_matrix',
    visualizerPreset: 'neq_paid',
  },
  {
    id: 'diag_join_2',
    subskill: 'joins',
    levelTarget: 3,
    kind: 'predict',
    isDiagnostic: true,
    title: 'Diagnostic 2 of 4: LEFT JOIN with WHERE',
    prompt:
      'Kavya is in customers (id 4) and has zero rows in orders. Does Kavya appear in the result of this query?',
    codeSnippet: `SELECT c.name, o.order_id\nFROM customers c\nLEFT JOIN orders o\n  ON c.customer_id = o.customer_id\nWHERE o.status = 'paid';`,
    predictOptions: [
      {
        id: 'opt_yes',
        label: 'Yes, with order_id = NULL because LEFT JOIN keeps every customer',
        isCorrect: false,
        misconceptionId: 'where_before_join',
      },
      {
        id: 'opt_no',
        label: 'No, WHERE o.status = \'paid\' eliminates Kavya\'s NULL-padded row',
        isCorrect: true,
      },
      {
        id: 'opt_err',
        label: 'SQL raises a runtime NULL error',
        isCorrect: false,
      },
    ],
    rubricAtoms: [],
    misconceptions: [],
    vagueProbe: '',
    genericProbeAttempt1: '',
    genericProbeAttempt2: '',
    directExplanation: '',
    visualizerMode: 'join_pipeline',
    visualizerPreset: 'left_where_trap',
  },
  {
    id: 'diag_group_3',
    subskill: 'grouping',
    levelTarget: 3,
    kind: 'find_flaw',
    isDiagnostic: true,
    title: 'Diagnostic 3 of 4: Filtering aggregates',
    prompt:
      'Click the exact line in this query that causes an error when trying to list cities with more than 1 paid order.',
    flawLines: [
      { lineNumber: 1, code: 'SELECT c.city, COUNT(o.order_id) AS paid_orders' },
      { lineNumber: 2, code: 'FROM customers c' },
      { lineNumber: 3, code: 'JOIN orders o ON c.customer_id = o.customer_id' },
      {
        lineNumber: 4,
        code: "WHERE o.status = 'paid' AND COUNT(o.order_id) > 1",
        isBuggy: true,
      },
      { lineNumber: 5, code: 'GROUP BY c.city;' },
    ],
    rubricAtoms: [],
    misconceptions: [],
    vagueProbe: '',
    genericProbeAttempt1: '',
    genericProbeAttempt2: '',
    directExplanation: '',
    visualizerMode: 'execution_order',
    visualizerPreset: 'where_vs_having',
  },
  {
    id: 'diag_window_4',
    subskill: 'windows',
    levelTarget: 4,
    kind: 'predict',
    isDiagnostic: true,
    title: 'Diagnostic 4 of 4: Ties in ranking functions',
    prompt:
      'In employees, Engineering salaries are Ananya (180), Dev (140), and Sanya (140). What ranks does DENSE_RANK() OVER (ORDER BY salary DESC) assign to Ananya, Dev, Sanya, and a hypothetical fourth engineer at 120?',
    codeSnippet: `SELECT name, salary,\n  DENSE_RANK() OVER (ORDER BY salary DESC) AS rnk\nFROM employees\nWHERE dept = 'Engineering';`,
    predictOptions: [
      { id: 'opt_1234', label: '1, 2, 3, 4', isCorrect: false },
      { id: 'opt_1224', label: '1, 2, 2, 4 (skips 3)', isCorrect: false },
      { id: 'opt_1223', label: '1, 2, 2, 3 (no gap after tie)', isCorrect: true },
      { id: 'opt_1334', label: '1, 3, 3, 4', isCorrect: false },
    ],
    rubricAtoms: [],
    misconceptions: [],
    vagueProbe: '',
    genericProbeAttempt1: '',
    genericProbeAttempt2: '',
    directExplanation: '',
    visualizerMode: 'group_window',
    visualizerPreset: 'window_ties',
  },
]

export const QUESTION_BANK: QuestionCard[] = [
  // =========================================================================
  // 1. FILTERING & NULL LOGIC
  // =========================================================================
  {
    id: 'null_explain_1',
    subskill: 'filtering_nulls',
    levelTarget: 2,
    kind: 'explain',
    title: 'Why status != \'paid\' drops NULL rows',
    prompt:
      'Order 105 has status = NULL. In your own words, why does WHERE status != \'paid\' exclude order 105 even though NULL is clearly not the string \'paid\'?',
    codeSnippet: `SELECT order_id, status\nFROM orders\nWHERE status != 'paid';\n-- Order 105 (status = NULL) is missing from the output.`,
    rubricAtoms: [
      {
        id: 'r_unknown',
        label: 'Recognizes NULL comparison yields UNKNOWN (not TRUE)',
        reference:
          'Comparing any value to NULL using != evaluates to UNKNOWN instead of TRUE in three-valued logic.',
        cues: ['unknown', 'not true', 'neither true nor false', 'three valued', '3 valued', 'evaluates to null', 'returns null'],
        antiCues: ['evaluates to true', 'returns true'],
        required: true,
      },
      {
        id: 'r_where_keeps_true',
        label: 'Knows WHERE only keeps rows that evaluate strictly to TRUE',
        reference:
          'WHERE filters out both FALSE and UNKNOWN rows, keeping only rows where the predicate is strictly TRUE.',
        cues: ['where only keeps true', 'drops unknown', 'filters out unknown', 'not equal fails', 'is null', 'missing value', 'absent'],
      },
    ],
    minRubricMatches: 1,
    misconceptions: [
      {
        id: 'm_null_is_empty',
        label: 'Treats NULL as an empty string or zero',
        reference: 'NULL is treated as an empty string or zero so SQL skips empty fields automatically.',
        cues: ['empty string', 'zero', 'blank', '0'],
        probeAttempt1:
          'Careful: if status were an empty string \'\', what would \'\' != \'paid\' evaluate to? It would be TRUE and keep the row! So NULL cannot behave like an empty string. What does NULL actually represent in SQL?',
        probeAttempt2:
          'In SQL, NULL means "value unknown". If I ask you "is an unknown word different from \'paid\'?", can you answer TRUE, FALSE, or UNKNOWN?',
      },
      {
        id: 'm_sql_skips_null_always',
        label: 'Thinks WHERE always deletes NULL rows regardless of operator',
        reference: 'SQL always ignores or removes rows containing NULL in any WHERE clause.',
        cues: ['always ignores null', 'always removes null', 'cannot query null'],
        probeAttempt1:
          'Are you sure WHERE always drops NULL rows? What happens if you write WHERE status IS NULL instead of WHERE status != \'paid\'?',
        probeAttempt2:
          'IS NULL keeps order 105 because IS NULL returns TRUE. Now contrast that with status != \'paid\': what truth value does != return when one side is NULL?',
      },
    ],
    vagueProbe:
      'Too broad. Trace order 105 directly: substitute NULL into `NULL != \'paid\'`. Does SQL evaluate that expression to TRUE, FALSE, or something else?',
    genericProbeAttempt1:
      'Think of NULL as "missing / unknown". If you compare an unknown value to \'paid\' with !=, what truth value does SQL produce, and does WHERE keep it?',
    genericProbeAttempt2:
      'SQL uses three-valued logic: TRUE, FALSE, and UNKNOWN. Which of those three does `NULL != \'paid\'` evaluate to, and which ones does WHERE keep?',
    directExplanation:
      'SQL uses three-valued logic (TRUE, FALSE, UNKNOWN). Because NULL represents an unknown value, `NULL != \'paid\'` evaluates to UNKNOWN rather than TRUE, and WHERE keeps only rows that evaluate strictly to TRUE. To include NULL rows, you must write `status != \'paid\' OR status IS NULL`.',
    devilsAdvocate: {
      pushback:
        'Hold on. What if I wrap it in NOT: `WHERE NOT (status = \'paid\')`? Surely flipping the result brings order 105 back, right?',
      options: [
        {
          id: 'da_yes',
          label: 'Yes, NOT flips it so NULL rows return.',
          isCorrectDefense: false,
          feedback:
            'Look at the Truth Matrix: `NULL = \'paid\'` is UNKNOWN, and `NOT (UNKNOWN)` is STILL UNKNOWN! Wrapping in NOT does not rescue NULL rows.',
        },
        {
          id: 'da_no',
          label: 'No. `NULL = \'paid\'` is UNKNOWN, and `NOT (UNKNOWN)` is still UNKNOWN.',
          isCorrectDefense: true,
          feedback:
            'Rock solid. Three-valued logic is closed under NOT: UNKNOWN stays UNKNOWN until you explicitly test `IS NULL` or use `COALESCE`.',
        },
      ],
    },
    disambiguationOptions: [
      {
        id: 'dis_1',
        label: 'Because `NULL != \'paid\'` evaluates to UNKNOWN, and WHERE only keeps TRUE rows',
        mapsTo: 'correct',
      },
      {
        id: 'dis_2',
        label: 'Because SQL treats NULL like an empty string or zero',
        mapsTo: 'm_null_is_empty',
      },
      {
        id: 'dis_3',
        label: 'Because WHERE always drops any row with a NULL column',
        mapsTo: 'm_sql_skips_null_always',
      },
    ],
    visualizerMode: 'null_matrix',
    visualizerPreset: 'neq_paid',
  },
  {
    id: 'null_sql_2',
    subskill: 'filtering_nulls',
    levelTarget: 3,
    kind: 'sql_write',
    title: 'Include NULL rows safely',
    prompt:
      'Write a query returning `order_id` and `status` from `orders` for every order that is NOT \'paid\': including order 105 whose status is NULL. Sort by `order_id` ascending.',
    starterSql: `SELECT order_id, status\nFROM orders\nWHERE `,
    expectedSql: `SELECT order_id, status FROM orders WHERE status != 'paid' OR status IS NULL ORDER BY order_id ASC`,
    orderMatters: true,
    sqlChips: [
      "status != 'paid'",
      'OR status IS NULL',
      "COALESCE(status, '') != 'paid'",
      'ORDER BY order_id',
    ],
    rubricAtoms: [],
    misconceptions: [
      {
        id: 'm_forgot_is_null',
        label: 'Forgot IS NULL so order 105 vanished',
        reference: 'Used != paid without handling NULL',
        cues: [],
        diffSignature: 'missing_rows',
        probeAttempt1:
          'Look at your result: order 105 (Rohan, status = NULL) is missing! What predicate in SQL explicitly returns TRUE when status is NULL?',
        probeAttempt2:
          'You cannot use `= NULL`. Combine `status != \'paid\'` with `OR status IS NULL` (or wrap status in `COALESCE`). Try running that.',
      },
    ],
    vagueProbe: 'Write a SELECT query against `orders` and click Run SQL.',
    genericProbeAttempt1:
      'Check which rows are missing or extra compared to the 3 non-paid orders (104, 105, 108). How should order 105 be matched?',
    genericProbeAttempt2:
      'Remember: `status != \'paid\'` yields UNKNOWN for order 105. Add `OR status IS NULL` and `ORDER BY order_id`.',
    directExplanation:
      'Using `WHERE status != \'paid\' OR status IS NULL` (or `WHERE COALESCE(status, \'unknown\') != \'paid\'`) handles three-valued logic cleanly so order 105 is preserved alongside refunded and pending orders.',
    visualizerMode: 'null_matrix',
    visualizerPreset: 'is_null_fix',
  },
  {
    id: 'null_retest_not_in',
    subskill: 'filtering_nulls',
    levelTarget: 5,
    kind: 'explain',
    isRetestOf: 'null_explain_1',
    title: 'Edge case: Why NOT IN returns zero rows',
    prompt:
      'Ananya is the CEO in `employees` (manager_id = NULL). Why does `SELECT name FROM employees WHERE emp_id NOT IN (SELECT manager_id FROM employees)` return ZERO rows instead of listing non-managers?',
    codeSnippet: `SELECT name\nFROM employees\nWHERE emp_id NOT IN (\n  SELECT manager_id FROM employees\n);\n-- Returns 0 rows!`,
    rubricAtoms: [
      {
        id: 'r_and_chain',
        label: 'Understands NOT IN expands to an AND chain of != comparisons',
        reference:
          'NOT IN expands to emp_id != 10 AND emp_id != 13 AND emp_id != NULL.',
        cues: ['and', 'expands', 'all', 'every', 'compare', 'each', '!= null', 'not equal null'],
      },
      {
        id: 'r_null_poisons',
        label: 'Knows a single NULL in the subquery makes the whole NOT IN predicate UNKNOWN',
        reference:
          'Because manager_id contains NULL, emp_id != NULL is UNKNOWN, and TRUE AND UNKNOWN evaluates to UNKNOWN for every row.',
        cues: ['null', 'unknown', 'poisons', 'all rows', 'every row', 'false', 'zero rows', 'manager_id'],
        required: true,
      },
    ],
    minRubricMatches: 1,
    misconceptions: [
      {
        id: 'm_subquery_empty',
        label: 'Thinks the subquery returned no rows or threw an error',
        reference: 'The subquery is empty or invalid because of NULL.',
        cues: ['subquery is empty', 'syntax error', 'crashes', 'invalid'],
        probeAttempt1:
          'Run the inner query mentally: `SELECT manager_id FROM employees` actually returns 6 values: `(NULL, 10, 10, 10, 13, 10)`. Now rewrite `emp_id NOT IN (10, 13, NULL)` using `!=` and `AND`. What happens on the last comparison?',
        probeAttempt2:
          'For Dev (emp_id = 11): `11 != 10` is TRUE, `11 != 13` is TRUE, and `11 != NULL` is UNKNOWN. What is `TRUE AND TRUE AND UNKNOWN`?',
      },
    ],
    vagueProbe:
      'Be specific: rewrite `11 NOT IN (10, 13, NULL)` as a chain of `!=` checks joined by `AND`. Which piece poisons the entire expression?',
    genericProbeAttempt1:
      'Take one employee, Dev (emp_id = 11). `11 NOT IN (10, 13, NULL)` means `11 != 10 AND 11 != 13 AND 11 != NULL`. What does that whole AND chain evaluate to?',
    genericProbeAttempt2:
      'Because `11 != NULL` is UNKNOWN, `TRUE AND UNKNOWN` collapses to UNKNOWN for EVERY single employee. How does WHERE handle UNKNOWN?',
    directExplanation:
      '`x NOT IN (10, 13, NULL)` is logically equivalent to `x != 10 AND x != 13 AND x != NULL`. Because `x != NULL` is UNKNOWN, the entire AND chain evaluates to UNKNOWN for every row, producing zero output. Use `NOT EXISTS` or filter `WHERE manager_id IS NOT NULL` inside the subquery.',
    visualizerMode: 'null_matrix',
    visualizerPreset: 'not_in_trap',
  },

  // =========================================================================
  // 2. LOGICAL EXECUTION ORDER
  // =========================================================================
  {
    id: 'exec_order_explain_1',
    subskill: 'execution_order',
    levelTarget: 2,
    kind: 'explain',
    title: 'Why WHERE cannot use a SELECT alias',
    prompt:
      'This query fails in strict SQL (and PostgreSQL/Snowflake/BigQuery) with "column net_amount does not exist". Why can ORDER BY use `net_amount`, while WHERE cannot?',
    codeSnippet: `SELECT order_id, amount - 100 AS net_amount\nFROM orders\nWHERE net_amount > 1000\nORDER BY net_amount DESC;`,
    rubricAtoms: [
      {
        id: 'r_where_before_select',
        label: 'Knows WHERE executes before SELECT defines aliases',
        reference:
          'SQL logically executes FROM and WHERE before SELECT, so the alias net_amount does not exist yet when WHERE runs.',
        cues: ['where runs before select', 'before select', 'select runs after where', 'not created yet', 'not defined yet', 'alias does not exist', 'after where'],
        antiCues: ['select runs first', 'select runs before where'],
        required: true,
      },
      {
        id: 'r_order_after_select',
        label: 'Knows ORDER BY executes after SELECT',
        reference:
          'ORDER BY executes after SELECT, so the computed alias net_amount is already available to sort by.',
        cues: ['order by runs after select', 'after select', 'order by is last', 'order by comes after', 'already computed'],
      },
    ],
    minRubricMatches: 1,
    misconceptions: [
      {
        id: 'm_top_to_bottom',
        label: 'Assumes SQL executes top-to-bottom as written',
        reference: 'SQL executes SELECT first from top to bottom.',
        cues: ['top to bottom', 'select runs first', 'select is first', 'reads top down'],
        probeAttempt1:
          'If SQL really executed SELECT first from top to bottom, how would it know WHICH table to pull `amount` from before reading FROM? Which clause must execute first?',
        probeAttempt2:
          'Right: FROM runs first, then WHERE filters rows, and ONLY THEN does SELECT compute columns and aliases. Given that pipeline, why does `WHERE net_amount > 1000` fail while `ORDER BY net_amount` succeeds?',
      },
    ],
    vagueProbe:
      'Look at the execution pipeline on the right. Specifically compare WHEN `WHERE`, `SELECT`, and `ORDER BY` execute relative to each other.',
    genericProbeAttempt1:
      'At the exact moment SQL evaluates the WHERE clause, has the SELECT list been evaluated yet?',
    genericProbeAttempt2:
      'Trace the pipeline order: FROM -> WHERE -> SELECT -> ORDER BY. Why is `net_amount` invisible in step 2 but visible in step 4?',
    directExplanation:
      'SQL does not run top-to-bottom. Logical execution order is FROM -> JOIN -> WHERE -> GROUP BY -> HAVING -> SELECT -> ORDER BY. Because WHERE runs before SELECT, column aliases created in SELECT do not exist yet, whereas ORDER BY runs after SELECT and can see them.',
    devilsAdvocate: {
      pushback:
        'Wait: if I run `SELECT order_id, amount - 100 AS net_amount FROM orders WHERE net_amount > 1000` in SQLite right now, SQLite actually allows it! Does that mean SQL executes SELECT before WHERE?',
      options: [
        {
          id: 'da_sqlite_yes',
          label: 'Yes, SQLite runs SELECT before WHERE.',
          isCorrectDefense: false,
          feedback:
            'No! Even SQLite executes WHERE before SELECT logically: it just has a non-standard parser convenience that rewrites aliases. Relying on it breaks in Postgres, SQL Server, and Oracle.',
        },
        {
          id: 'da_sqlite_no',
          label: 'No, logical order is still FROM -> WHERE -> SELECT; SQLite just adds a non-standard alias rewrite.',
          isCorrectDefense: true,
          feedback:
            'Spot on. Knowing the difference between logical SQL execution order and engine-specific quirks saves you in interviews and production migrations.',
        },
      ],
    },
    disambiguationOptions: [
      {
        id: 'dis_eo_1',
        label: 'WHERE runs before SELECT (so the alias does not exist yet), while ORDER BY runs after SELECT',
        mapsTo: 'correct',
      },
      {
        id: 'dis_eo_2',
        label: 'SQL executes top-to-bottom starting with SELECT',
        mapsTo: 'm_top_to_bottom',
      },
    ],
    visualizerMode: 'execution_order',
    visualizerPreset: 'alias_order',
  },
  {
    id: 'exec_order_flaw_2',
    subskill: 'execution_order',
    levelTarget: 4,
    kind: 'find_flaw',
    title: 'Spot the pipeline-order bug with a window function',
    prompt:
      'Someone tried to fetch only the #1 highest order per customer using a window function directly inside WHERE. Click the line that violates SQL execution order.',
    flawLines: [
      { lineNumber: 1, code: 'SELECT customer_id, order_id, amount,' },
      {
        lineNumber: 2,
        code: '  ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY amount DESC) AS rn',
      },
      { lineNumber: 3, code: 'FROM orders' },
      {
        lineNumber: 4,
        code: 'WHERE ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY amount DESC) = 1;',
        isBuggy: true,
      },
    ],
    rubricAtoms: [],
    misconceptions: [],
    vagueProbe: 'Click the line that puts a late-stage calculation inside an early-stage clause.',
    genericProbeAttempt1:
      'Window functions are evaluated during the SELECT stage (after WHERE and GROUP BY). Which line tries to use one too early?',
    genericProbeAttempt2:
      'Line 4 puts `ROW_NUMBER() OVER (...)` inside `WHERE`, which runs before window functions exist. Click line 4 to confirm.',
    directExplanation:
      'Window functions run in the SELECT phase, strictly after WHERE, GROUP BY, and HAVING. To filter on a window result like `rn = 1`, wrap the query in a CTE or subquery first (or use QUALIFY in DuckDB/Snowflake/BigQuery).',
    visualizerMode: 'execution_order',
    visualizerPreset: 'window_in_where',
  },
  {
    id: 'exec_index_sargable_3',
    subskill: 'execution_order',
    levelTarget: 5,
    kind: 'explain',
    title: 'Index Sargability: Why wrapping order_date kills performance',
    prompt:
      'Suppose `orders(order_date)` has a B-Tree index over 10 million rows. Why does `WHERE STRFTIME(\'%m\', order_date) = \'02\'` trigger a full table scan, while `WHERE order_date >= \'2026-02-01\' AND order_date < \'2026-03-01\'` uses the index?',
    codeSnippet: `-- Slow (10,000,000 rows scanned)\nSELECT order_id FROM orders\nWHERE STRFTIME('%m', order_date) = '02';\n\n-- Fast (~24 B-Tree hops)\nSELECT order_id FROM orders\nWHERE order_date >= '2026-02-01'\n  AND order_date < '2026-03-01';`,
    rubricAtoms: [
      {
        id: 'r_btree_raw_values',
        label: 'Recognizes the B-Tree index stores raw sorted values, not function outputs',
        reference:
          'Wrapping an indexed column in a function like STRFTIME or YEAR breaks sargability because the B-Tree stores raw order_date values, forcing a full table scan.',
        cues: ['b-tree', 'btree', 'sargable', 'function', 'full table scan', 'raw', 'cannot seek', 'index', 'every row'],
        antiCues: ['still uses the index', 'uses the b-tree directly'],
        required: true,
      },
      {
        id: 'r_bare_column_range',
        label: 'Knows keeping the indexed column bare enables an index range scan',
        reference:
          'Keeping order_date bare on one side with a range predicate allows the optimizer to traverse the sorted B-Tree directly.',
        cues: ['bare', 'range', 'sorted', 'seek', 'traverse', 'log', 'index scan', 'range scan'],
      },
    ],
    minRubricMatches: 1,
    misconceptions: [
      {
        id: 'm_func_uses_index',
        label: 'Assumes the database still uses the B-Tree index through a function call',
        reference: 'Wrapping the indexed column in YEAR() or STRFTIME() still uses the B-Tree index directly.',
        cues: ['still uses', 'uses the index', 'index still works'],
        probeAttempt1:
          'Look at the B-Tree diagram on the right: the tree nodes store sorted strings like `2026-02-01`, NOT `02`. If I hand you a phonebook sorted by last name and ask for everyone whose 3rd letter is "a", can you binary-search it or must you read every line?',
        probeAttempt2:
          'Exactly: you have to scan every row (a full table scan). To let the B-Tree jump straight to February, what must stay unwrapped on the left side of the comparison?',
      },
    ],
    vagueProbe:
      'Be specific about the index structure: what values are stored inside the B-Tree, and why does calling a function on `order_date` prevent seeking into it?',
    genericProbeAttempt1:
      'Think about what the sorted B-Tree actually indexes (raw `order_date` values). What must SQL do when you wrap `order_date` inside `STRFTIME(...)`?',
    genericProbeAttempt2:
      'Wrapping an indexed column in a function breaks sargability and forces a full table scan; a range on the bare column allows an O(log N) B-Tree index range scan.',
    directExplanation:
      'A B-Tree index stores raw sorted values of `order_date`, not outputs of `STRFTIME(...)`. Wrapping the column breaks sargability and forces a full table scan, whereas keeping `order_date` bare in a range predicate lets SQL seek straight down the B-Tree.',
    devilsAdvocate: {
      pushback:
        'What about simple arithmetic like `WHERE amount + 100 > 1300` on an indexed `amount` column? Surely addition is simple enough that the B-Tree still works, right?',
      options: [
        {
          id: 'da_math_yes',
          label: 'Yes, simple addition does not affect B-Tree index usage.',
          isCorrectDefense: false,
          feedback:
            'Toggle `amount + 100 > 1300` in the B-Tree Lab! Most optimizers do not algebraically rewrite column expressions, so `amount + 100` STILL causes a full scan. Always move math to the constant side: `amount > 1200`.',
        },
        {
          id: 'da_math_no',
          label: 'No! Arithmetic on the indexed column also breaks sargability; rewrite it as `amount > 1200`.',
          isCorrectDefense: true,
          feedback:
            'Spot on. Keep indexed columns completely bare on one side of the operator so the optimizer can perform an index range scan.',
        },
      ],
    },
    disambiguationOptions: [
      {
        id: 'dis_idx_1',
        label: 'Wrapping order_date in a function breaks sargability and forces a full scan; keeping it bare enables a B-Tree range scan',
        mapsTo: 'correct',
      },
      {
        id: 'dis_idx_2',
        label: 'STRFTIME still traverses the B-Tree index normally',
        mapsTo: 'm_func_uses_index',
      },
    ],
    visualizerMode: 'index_scan',
    visualizerPreset: 'nonsargable_year',
  },

  // =========================================================================
  // 3. JOIN MECHANICS & FAN-OUT
  // =========================================================================
  {
    id: 'join_explain_1',
    subskill: 'joins',
    levelTarget: 2,
    kind: 'explain',
    title: 'The silent LEFT JOIN to INNER JOIN conversion',
    prompt:
      'Look at the interactive Join Pipeline on the right. We used LEFT JOIN specifically to keep Kavya (0 orders), yet Kavya disappeared when we added `WHERE o.status = \'paid\'`. Explain step-by-step why that happened.',
    codeSnippet: `SELECT c.name, o.order_id, o.status\nFROM customers c\nLEFT JOIN orders o\n  ON c.customer_id = o.customer_id\nWHERE o.status = 'paid';`,
    rubricAtoms: [
      {
        id: 'r_null_pad',
        label: 'Notes LEFT JOIN creates a row for Kavya with o.status = NULL',
        reference:
          'After the LEFT JOIN runs, Kavya has a row where all columns from orders including o.status are NULL.',
        cues: ['null', 'unmatched', 'kavya', 'no order', 'padded', 'missing'],
        required: true,
      },
      {
        id: 'r_where_after',
        label: 'Explains WHERE runs after the LEFT JOIN and rejects NULL = \'paid\'',
        reference:
          'WHERE executes after the LEFT JOIN and evaluates NULL = paid to UNKNOWN, filtering out Kavya and effectively turning the LEFT JOIN into an INNER JOIN.',
        cues: ['after', 'where runs after', 'apram', 'appuram', 'piragu', 'baad', 'filters out', 'drops', 'drop', 'poyidum', 'unknown', 'inner join', 'eliminates', 'removes', 'not true'],
        antiCues: ['where runs before join', 'before the join', 'join ku munnadi', 'join se pehle'],
        required: true,
      },
    ],
    minRubricMatches: 2,
    misconceptions: [
      {
        id: 'm_where_before_join',
        label: 'Thinks WHERE filters orders before the LEFT JOIN runs',
        reference: 'WHERE filters the orders table before the LEFT JOIN happens.',
        cues: ['before join', 'before the join', 'runs first', 'filters orders first', 'join ku munnadi', 'munnadi run', 'join se pehle'],
        probeAttempt1:
          'Wait: if WHERE really filtered `orders` BEFORE the LEFT JOIN, `customers` would be untouched, so Kavya would STILL survive the LEFT JOIN with NULLs! Look at step 2 vs step 3 in the pipeline visualizer. When does WHERE actually run?',
        probeAttempt2:
          'Step 2 (LEFT JOIN) runs first and emits `(Kavya, order_id=NULL, status=NULL)`. Then step 3 (`WHERE o.status = \'paid\'`) inspects that joined row. What happens to `NULL = \'paid\'`?',
      },
      {
        id: 'm_left_behaves_like_inner',
        label: 'Thinks LEFT JOIN only keeps matching rows',
        reference: 'LEFT JOIN only returns rows that match in both tables.',
        cues: ['only matching', 'both tables', 'no match so dropped by join'],
        probeAttempt1:
          'Toggle Step 2 in the visualizer on the right: right after `LEFT JOIN` (before WHERE), IS Kavya present in the intermediate table?',
        probeAttempt2:
          'Yes! LEFT JOIN DOES keep Kavya with `o.status = NULL`. It is the NEXT clause (`WHERE o.status = \'paid\'`) that kills her row. Why does WHERE reject `o.status = NULL`?',
      },
    ],
    vagueProbe:
      'Trace Kavya\'s row across two specific stages: what is `o.status` right after `LEFT JOIN`, and what happens to that row when `WHERE o.status = \'paid\'` executes?',
    genericProbeAttempt1:
      'You are close. Make both steps explicit: (1) what value sits in `o.status` for Kavya right after the LEFT JOIN, and (2) when does WHERE run on that row?',
    genericProbeAttempt2:
      'After LEFT JOIN, Kavya has `o.status = NULL`. Because WHERE executes AFTER the join, it tests `NULL = \'paid\'` -> UNKNOWN, dropping Kavya.',
    directExplanation:
      'LEFT JOIN runs first and preserves Kavya with `o.status = NULL`. Because WHERE runs AFTER the join, it evaluates `NULL = \'paid\'` -> UNKNOWN and discards her row, silently converting your LEFT JOIN into an INNER JOIN. Move the condition into the `ON` clause to filter `orders` before preserving unmatched customers.',
    devilsAdvocate: {
      pushback:
        'Are you sure moving `AND o.status = \'paid\'` into the `ON` clause is identical to filtering an `INNER JOIN`? What happens to Rohan (order 105, status = NULL) when you put `AND o.status = \'paid\'` inside `LEFT JOIN ... ON`?',
      options: [
        {
          id: 'da_rohan_dropped',
          label: 'Rohan disappears because order 105 is not paid.',
          isCorrectDefense: false,
          feedback:
            'Look at the visualizer by toggling "Filter in ON"! Because it is a LEFT JOIN, Rohan still stays in the output with `order_id = NULL`, just like Kavya.',
        },
        {
          id: 'da_rohan_kept',
          label: 'Rohan still appears with order_id = NULL because he had no matching paid order.',
          isCorrectDefense: true,
          feedback:
            'Exactly right. `ON` decides which right-table rows match; `LEFT JOIN` still preserves every left-table customer who ends up with zero matches.',
        },
      ],
    },
    disambiguationOptions: [
      {
        id: 'dis_j1',
        label: 'LEFT JOIN keeps Kavya with o.status = NULL, then WHERE runs after and rejects NULL = \'paid\'',
        mapsTo: 'correct',
      },
      {
        id: 'dis_j2',
        label: 'WHERE filters the orders table before the LEFT JOIN happens',
        mapsTo: 'm_where_before_join',
      },
      {
        id: 'dis_j3',
        label: 'LEFT JOIN dropped Kavya immediately because she had no orders',
        mapsTo: 'm_left_behaves_like_inner',
      },
    ],
    visualizerMode: 'join_pipeline',
    visualizerPreset: 'left_where_trap',
  },
  {
    id: 'join_sql_2',
    subskill: 'joins',
    levelTarget: 3,
    kind: 'sql_write',
    title: 'Preserve all customers while filtering paid orders',
    prompt:
      'Write a query returning `c.name` and `COUNT(o.order_id) AS paid_count` for ALL 6 customers (including Kavya and Rohan with 0 paid orders). Sort by `c.customer_id` ascending.',
    starterSql: `SELECT c.name, COUNT(o.order_id) AS paid_count\nFROM customers c\nLEFT JOIN orders o\n  ON c.customer_id = o.customer_id\n`,
    expectedSql: `SELECT c.name, COUNT(o.order_id) AS paid_count FROM customers c LEFT JOIN orders o ON c.customer_id = o.customer_id AND o.status = 'paid' GROUP BY c.customer_id, c.name ORDER BY c.customer_id ASC`,
    orderMatters: true,
    sqlChips: [
      "AND o.status = 'paid'",
      'GROUP BY c.customer_id, c.name',
      'ORDER BY c.customer_id',
      'COUNT(o.order_id)',
    ],
    rubricAtoms: [],
    misconceptions: [
      {
        id: 'm_put_in_where',
        label: 'Placed o.status = paid inside WHERE',
        reference: 'Put filter in WHERE instead of ON',
        cues: [],
        diffSignature: 'dropped_unmatched_left',
        probeAttempt1:
          'Look at your output: Kavya and Rohan vanished! You kept `o.status = \'paid\'` in WHERE (or used INNER JOIN). Where must the `o.status = \'paid\'` filter live so unmatched customers survive with count 0?',
        probeAttempt2:
          'Move `AND o.status = \'paid\'` directly into the `LEFT JOIN ... ON` clause and remove it from `WHERE`. Then group by `c.customer_id, c.name`.',
      },
    ],
    vagueProbe: 'Write and run your SQL query to verify all 6 customers appear.',
    genericProbeAttempt1:
      'Check your row count: we need all 6 customers (Aarav: 2, Priya: 1, Rohan: 0, Kavya: 0, Vikram: 1, Meera: 1). Which clause dropped the zero-order customers, or did you use COUNT(*) instead of COUNT(o.order_id)?',
    genericProbeAttempt2:
      'Two key details: put `AND o.status = \'paid\'` inside `ON`, and use `COUNT(o.order_id)` (not `COUNT(*)`, which would count Kavya\'s NULL row as 1!).',
    directExplanation:
      'Putting `AND o.status = \'paid\'` inside the `ON` clause filters orders during matching while keeping every customer. Paired with `COUNT(o.order_id)` (which skips NULLs), customers with no paid orders cleanly get `0`.',
    visualizerMode: 'join_pipeline',
    visualizerPreset: 'left_on_fix',
  },
  {
    id: 'join_fanout_3',
    subskill: 'joins',
    levelTarget: 5,
    kind: 'predict',
    isRetestOf: 'join_explain_1',
    title: 'Edge case: The silent JOIN fan-out bug',
    prompt:
      'Order 101 has `orders.amount = 1200` and TWO rows in `order_items` (Keyboard 800 + USB-C Hub 400). What does `SUM(o.amount)` return for order 101 in this query?',
    codeSnippet: `SELECT o.order_id, SUM(o.amount) AS wrong_total\nFROM orders o\nJOIN order_items oi ON o.order_id = oi.order_id\nWHERE o.order_id = 101\nGROUP BY o.order_id;`,
    predictOptions: [
      { id: 'f_1200', label: '1200 (the actual order total)', isCorrect: false, misconceptionId: 'm_ignores_fanout' },
      { id: 'f_2400', label: '2400 (double-counted because 2 line items duplicated order 101)', isCorrect: true },
      { id: 'f_800', label: '800 (only the first matching item)', isCorrect: false },
    ],
    rubricAtoms: [],
    misconceptions: [
      {
        id: 'm_ignores_fanout',
        label: 'Forgets 1-to-many join duplicates parent columns',
        reference: 'Assumes SUM deduplicates parent table rows automatically.',
        cues: [],
        probeAttempt1:
          'Before GROUP BY runs, how many rows exist for order 101 after joining `orders` (1 row) to `order_items` (2 rows)? And what is `o.amount` on EACH of those rows?',
        probeAttempt2:
          'The 1-to-many join creates 2 rows for order 101, both carrying `o.amount = 1200`. What is `1200 + 1200`?',
      },
    ],
    vagueProbe: 'Trace how many joined rows order 101 produces before SUM runs.',
    genericProbeAttempt1:
      'A 1-to-many join copies every column of the "1" side onto every matching row of the "many" side. How many times does `1200` appear before `SUM` runs?',
    genericProbeAttempt2:
      'Order 101 joins to 2 `order_items` rows, so `o.amount = 1200` appears twice and `SUM(o.amount)` produces 2400.',
    directExplanation:
      'Joining a parent table (`orders`) to a child table (`order_items`) fans out each order row across all of its line items. Summing a parent-level column (`o.amount`) after a 1-to-many join silently multiplies the total: always aggregate child tables before joining, or sum child-level amounts (`oi.qty * oi.unit_price`).',
    visualizerMode: 'join_pipeline',
    visualizerPreset: 'fanout_demo',
  },

  // =========================================================================
  // 4. GROUPING & AGGREGATION
  // =========================================================================
  {
    id: 'group_explain_1',
    subskill: 'grouping',
    levelTarget: 2,
    kind: 'explain',
    title: 'COUNT(*) vs COUNT(o.order_id) after LEFT JOIN',
    prompt:
      'Kavya has zero rows in `orders`. After `customers LEFT JOIN orders`, why does `COUNT(*)` return `1` for Kavya while `COUNT(o.order_id)` returns `0`?',
    codeSnippet: `SELECT c.name,\n  COUNT(*) AS cnt_star,\n  COUNT(o.order_id) AS cnt_col\nFROM customers c\nLEFT JOIN orders o ON c.customer_id = o.customer_id\nGROUP BY c.name;`,
    rubricAtoms: [
      {
        id: 'r_star_counts_rows',
        label: 'Knows COUNT(*) counts every row in the group including NULL-padded rows',
        reference:
          'COUNT(*) counts all rows in the group regardless of NULLs, and Kavya has 1 NULL-padded row from the LEFT JOIN.',
        cues: ['count(*) counts rows', 'counts all rows', 'every row', 'including null', 'one row', '1 row', 'null row'],
        required: true,
      },
      {
        id: 'r_col_skips_null',
        label: 'Knows COUNT(column) ignores NULL values',
        reference:
          'COUNT(o.order_id) only counts non-NULL values of o.order_id, and since Kavya has o.order_id = NULL, it returns 0.',
        cues: ['ignores null', 'skips null', 'non-null', 'non null', 'not null', 'order_id is null', 'null values'],
        required: true,
      },
    ],
    minRubricMatches: 2,
    misconceptions: [
      {
        id: 'm_count_same',
        label: 'Thinks COUNT(*) and COUNT(col) are identical except for speed',
        reference: 'COUNT(*) and COUNT(col) return the same number.',
        cues: ['same', 'only faster', 'identical', 'performance'],
        probeAttempt1:
          'They return the same number ONLY when the column has no NULLs! For Kavya\'s joined row `(Kavya, order_id=NULL)`, is there 1 row in her group? Yes. Is `o.order_id` non-NULL? No. Now re-evaluate both counts.',
        probeAttempt2:
          '`COUNT(*)` asks "how many rows are in Kavya\'s bucket?" `COUNT(o.order_id)` asks "how many non-NULL `order_id` values are in Kavya\'s bucket?" What are those two numbers?',
      },
    ],
    vagueProbe:
      'Be precise about BOTH functions: what does `COUNT(*)` count vs what does `COUNT(o.order_id)` skip for Kavya\'s NULL-padded row?',
    genericProbeAttempt1:
      'You explained one half. Make sure you contrast what `COUNT(*)` counts (rows) versus what `COUNT(o.order_id)` ignores (NULLs).',
    genericProbeAttempt2:
      'Kavya has 1 row in the joined output with `o.order_id = NULL`. `COUNT(*)` counts rows (1); `COUNT(column)` skips NULLs (0).',
    directExplanation:
      '`COUNT(*)` counts every row in a group, including Kavya\'s 1 NULL-padded row from the LEFT JOIN. `COUNT(o.order_id)` counts only non-NULL values in `o.order_id`, so it correctly returns `0` for customers with no matching orders.',
    devilsAdvocate: {
      pushback:
        'Wait: what about `COUNT(1)`? People say `COUNT(1)` is smarter or avoids counting NULLs. For Kavya, does `COUNT(1)` return `0` or `1`?',
      options: [
        {
          id: 'da_c1_zero',
          label: '0, because it checks the first column.',
          isCorrectDefense: false,
          feedback:
            'Careful! `1` is the literal integer 1, NOT column #1! Since the constant `1` is never NULL, `COUNT(1)` behaves identically to `COUNT(*)` and returns 1 for Kavya.',
        },
        {
          id: 'da_c1_one',
          label: '1, because the literal `1` is never NULL on Kavya\'s row.',
          isCorrectDefense: true,
          feedback:
            'Sharp! `COUNT(expr)` counts rows where `expr IS NOT NULL`. Because `1` is never NULL, `COUNT(1)` equals `COUNT(*)`.',
        },
      ],
    },
    disambiguationOptions: [
      {
        id: 'dis_g1',
        label: 'COUNT(*) counts Kavya\'s 1 NULL-padded row, while COUNT(o.order_id) ignores NULLs and returns 0',
        mapsTo: 'correct',
      },
      {
        id: 'dis_g2',
        label: 'COUNT(*) and COUNT(col) always return the same result',
        mapsTo: 'm_count_same',
      },
    ],
    visualizerMode: 'group_window',
    visualizerPreset: 'group_vs_window',
  },
  {
    id: 'group_sql_2',
    subskill: 'grouping',
    levelTarget: 4,
    kind: 'sql_write',
    title: 'Filter groups with HAVING, rows with WHERE',
    prompt:
      'Find every `city` whose total PAID order revenue (`SUM(o.amount)`) is strictly greater than `2000`. Return `city` and `total_paid`, ordered by `total_paid` descending.',
    starterSql: `SELECT c.city, SUM(o.amount) AS total_paid\nFROM customers c\nJOIN orders o ON c.customer_id = o.customer_id\n`,
    expectedSql: `SELECT c.city, SUM(o.amount) AS total_paid FROM customers c JOIN orders o ON c.customer_id = o.customer_id WHERE o.status = 'paid' GROUP BY c.city HAVING SUM(o.amount) > 2000 ORDER BY total_paid DESC`,
    orderMatters: true,
    sqlChips: [
      "WHERE o.status = 'paid'",
      'GROUP BY c.city',
      'HAVING SUM(o.amount) > 2000',
      'ORDER BY total_paid DESC',
    ],
    rubricAtoms: [],
    misconceptions: [
      {
        id: 'm_agg_in_where',
        label: 'Put SUM(o.amount) > 2000 inside WHERE',
        reference: 'Used aggregate function in WHERE clause',
        cues: [],
        diffSignature: 'where_aggregate_error',
        probeAttempt1:
          'SQLite threw a misuse-of-aggregate error! Look at the execution pipeline: when WHERE runs, have the city buckets been summed yet? Which clause filters AFTER GROUP BY?',
        probeAttempt2:
          'Keep `WHERE o.status = \'paid\'` before GROUP BY (row filter), and move `SUM(o.amount) > 2000` into `HAVING` after `GROUP BY c.city`.',
      },
    ],
    vagueProbe: 'Write the SQL query using WHERE, GROUP BY, and HAVING, then run it.',
    genericProbeAttempt1:
      'Check two things: (1) did you filter `o.status = \'paid\'` BEFORE grouping so refunded/pending orders are excluded, and (2) did you filter `SUM(o.amount) > 2000` with HAVING?',
    genericProbeAttempt2:
      'Mumbai has Priya (1500 paid) + Vikram (1200 paid) = 2700. Bengaluru has Aarav (1200 + 800 = 2000, not > 2000). Filter with `WHERE o.status = \'paid\'`, `GROUP BY c.city`, and `HAVING SUM(o.amount) > 2000`.',
    directExplanation:
      'Use `WHERE o.status = \'paid\'` to discard non-paid rows BEFORE grouping, then `GROUP BY c.city`, and finally `HAVING SUM(o.amount) > 2000` to filter the aggregated city totals.',
    visualizerMode: 'group_window',
    visualizerPreset: 'group_having',
  },

  // =========================================================================
  // 5. SUBQUERIES & EXISTS
  // =========================================================================
  {
    id: 'subq_sql_1',
    subskill: 'subqueries',
    levelTarget: 3,
    kind: 'sql_write',
    title: 'Find non-managers safely with NOT EXISTS',
    prompt:
      'Return the `name` of every employee in `employees` who does NOT manage anyone (their `emp_id` never appears as another row\'s `manager_id`), sorted alphabetically by `name`. Watch out for Ananya\'s `manager_id = NULL`!',
    starterSql: `SELECT e.name\nFROM employees e\nWHERE `,
    expectedSql: `SELECT e.name FROM employees e WHERE NOT EXISTS (SELECT 1 FROM employees sub WHERE sub.manager_id = e.emp_id) ORDER BY e.name ASC`,
    orderMatters: true,
    sqlChips: [
      'NOT EXISTS (SELECT 1 FROM employees sub WHERE sub.manager_id = e.emp_id)',
      'e.emp_id NOT IN (SELECT manager_id FROM employees WHERE manager_id IS NOT NULL)',
      'ORDER BY e.name ASC',
    ],
    rubricAtoms: [],
    misconceptions: [
      {
        id: 'm_not_in_null_poison',
        label: 'Used NOT IN without filtering NULL manager_id',
        reference: 'Used NOT IN (SELECT manager_id FROM employees)',
        cues: [],
        diffSignature: 'null_not_in_trap',
        probeAttempt1:
          'Boom: your query returned ZERO rows! Remember Ananya has `manager_id = NULL`. Why did `NOT IN` return 0 rows, and how does `NOT EXISTS` (or filtering NULL inside the subquery) dodge it?',
        probeAttempt2:
          'Try `WHERE NOT EXISTS (SELECT 1 FROM employees sub WHERE sub.manager_id = e.emp_id)`: it only tests equality per match and never gets poisoned by NULLs!',
      },
    ],
    vagueProbe: 'Write a SELECT query using NOT EXISTS (or NULL-safe NOT IN) and run it.',
    genericProbeAttempt1:
      'Ananya (10) and Kabir (13) are managers; Arjun, Dev, Neha, and Sanya manage nobody. Check why your query included or excluded rows.',
    genericProbeAttempt2:
      'Use `WHERE NOT EXISTS (SELECT 1 FROM employees sub WHERE sub.manager_id = e.emp_id) ORDER BY e.name ASC`.',
    directExplanation:
      '`NOT EXISTS` checks whether any row satisfies `sub.manager_id = e.emp_id`. NULL rows simply fail the equality check and never poison the result, making `NOT EXISTS` strictly safer than `NOT IN` on nullable columns.',
    visualizerMode: 'null_matrix',
    visualizerPreset: 'not_in_trap',
  },
  {
    id: 'subq_explain_2',
    subskill: 'subqueries',
    levelTarget: 4,
    kind: 'explain',
    title: 'Why NOT EXISTS survives NULLs when NOT IN fails',
    prompt:
      'In `employees`, `manager_id` contains a NULL (Ananya). Why does `WHERE NOT EXISTS (SELECT 1 FROM employees sub WHERE sub.manager_id = e.emp_id)` still return Arjun, Dev, Neha, and Sanya cleanly?',
    codeSnippet: `SELECT e.name\nFROM employees e\nWHERE NOT EXISTS (\n  SELECT 1 FROM employees sub\n  WHERE sub.manager_id = e.emp_id\n);`,
    rubricAtoms: [
      {
        id: 'r_two_valued',
        label: 'Knows EXISTS / NOT EXISTS is strictly two-valued (TRUE or FALSE, never UNKNOWN)',
        reference:
          'EXISTS returns a strict boolean TRUE or FALSE based only on whether the subquery returns at least one matching row, never UNKNOWN.',
        cues: ['true or false', 'two valued', 'boolean', 'at least one row', 'zero rows', 'empty', 'no matching row', 'returns no rows'],
      },
      {
        id: 'r_inner_where_drops_null',
        label: 'Explains the inner WHERE drops the NULL row instead of poisoning an AND chain',
        reference:
          'Inside the subquery, NULL = e.emp_id is UNKNOWN so the inner WHERE skips Ananya\'s row, leaving 0 rows for non-managers so NOT EXISTS evaluates to TRUE.',
        cues: ['inner where', 'skips', 'ignores', 'drops', 'does not match', 'no row', 'not poisoned', 'equality'],
        required: true,
      },
    ],
    minRubricMatches: 1,
    misconceptions: [
      {
        id: 'm_exists_select_1',
        label: 'Thinks SELECT 1 avoids reading NULL columns',
        reference: 'Because SELECT 1 returns 1 instead of NULL.',
        cues: ['select 1', 'returns 1', 'never null because 1'],
        probeAttempt1:
          'Wait: `SELECT NULL` inside `EXISTS (SELECT NULL FROM ...)` behaves identically to `SELECT 1`! `EXISTS` does not inspect the selected value at all: it only counts whether any row survives the inner WHERE. What happens to `sub.manager_id = e.emp_id` when `sub.manager_id` is NULL?',
        probeAttempt2:
          'For Dev (emp_id = 11), `NULL = 11` is UNKNOWN, so the inner WHERE skips Ananya\'s row. Zero rows come out of the subquery. What does `NOT EXISTS (0 rows)` return?',
      },
    ],
    vagueProbe:
      'Trace Dev (emp_id = 11) through the inner subquery: what happens when `sub.manager_id` is NULL, how many rows come out of the subquery, and what does `NOT EXISTS` return?',
    genericProbeAttempt1:
      'Focus on the difference: in `NOT EXISTS`, Ananya\'s NULL row fails `sub.manager_id = e.emp_id` inside the subquery. Does that poison the outer query, or does the subquery simply return 0 rows?',
    genericProbeAttempt2:
      'When `sub.manager_id` is NULL, `NULL = 11` is UNKNOWN so the inner WHERE discards that row. With 0 matching rows returned, `NOT EXISTS` evaluates cleanly to TRUE.',
    directExplanation:
      'Inside `NOT EXISTS`, `sub.manager_id = e.emp_id` evaluates to UNKNOWN for NULL rows, so the inner WHERE simply omits them. `EXISTS` only asks "did at least 1 row survive?": a strict TRUE/FALSE check that never turns into UNKNOWN.',
    visualizerMode: 'null_matrix',
    visualizerPreset: 'not_in_trap',
  },

  // =========================================================================
  // 6. WINDOW FUNCTIONS
  // =========================================================================
  {
    id: 'win_explain_1',
    subskill: 'windows',
    levelTarget: 2,
    kind: 'explain',
    title: 'GROUP BY collapse vs Window Function preservation',
    prompt:
      'Look at the Group vs Window visualizer on the right. Both `GROUP BY dept` and `OVER (PARTITION BY dept)` compute department averages: what is the fundamental structural difference in the output rows?',
    codeSnippet: `-- Query A\nSELECT dept, AVG(salary) FROM employees GROUP BY dept;\n\n-- Query B\nSELECT name, dept, salary, AVG(salary) OVER (PARTITION BY dept) FROM employees;`,
    rubricAtoms: [
      {
        id: 'r_group_collapses',
        label: 'Knows GROUP BY collapses multiple rows into one summary row per group',
        reference:
          'GROUP BY collapses or reduces rows into a single summary row per department, losing individual employee rows.',
        cues: ['collapse', 'reduces', 'one row per', 'single row', 'merges', 'fewer rows', '3 rows', 'aggregates into'],
        required: true,
      },
      {
        id: 'r_window_preserves',
        label: 'Knows OVER (PARTITION BY) preserves every original row while attaching the aggregate',
        reference:
          'A window function keeps all original employee rows intact and appends the department average alongside each row.',
        cues: ['keeps all', 'preserves', 'every row', 'original rows', 'all 6', 'each row', 'does not collapse', 'retains', 'same number of rows'],
        required: true,
      },
    ],
    minRubricMatches: 2,
    misconceptions: [
      {
        id: 'm_window_only_sorts',
        label: 'Thinks OVER only sorts or ranks rows',
        reference: 'Window functions are just for sorting.',
        cues: ['just sorts', 'only for ranking', 'orders the table'],
        probeAttempt1:
          'Look at the two outputs in the visualizer: Query A returns 3 rows (one per department). How many rows does Query B return, and can Query B show each employee\'s individual `name` and `salary` next to their department average?',
        probeAttempt2:
          'Contrast row counts: Query A collapses 6 employees into 3 department rows; what does Query B do to those 6 rows?',
      },
    ],
    vagueProbe:
      'Compare the exact row count and grain of Query A vs Query B: what happens to the 6 individual employee rows in each query?',
    genericProbeAttempt1:
      'You got one side! Explicitly contrast both: what `GROUP BY` does to row count vs what `OVER (PARTITION BY)` preserves.',
    genericProbeAttempt2:
      '`GROUP BY` collapses 6 rows into 3 department rows; `OVER (PARTITION BY dept)` preserves all 6 individual employee rows and stamps the department average onto each.',
    directExplanation:
      '`GROUP BY` changes the grain of your result by collapsing rows into one summary row per group. A window function (`OVER (PARTITION BY ...)`) computes the same aggregate across each partition while preserving every original row untouched.',
    devilsAdvocate: {
      pushback:
        'Wait: can you use `GROUP BY` and a Window Function in the SAME query? Or are they mutually exclusive?',
      options: [
        {
          id: 'da_win_no',
          label: 'They are mutually exclusive: you must pick one or the other.',
          isCorrectDefense: false,
          feedback:
            'Actually you CAN use both together! Remember execution order: `GROUP BY` runs first to produce one row per group, and then the Window Function runs in `SELECT` over those grouped rows (for example, `RANK() OVER (ORDER BY SUM(amount) DESC)`).',
        },
        {
          id: 'da_win_yes',
          label: 'Yes! GROUP BY runs first, then the Window Function runs over the grouped result.',
          isCorrectDefense: true,
          feedback:
            'Brilliant. Combining `GROUP BY` with `RANK() OVER (ORDER BY SUM(...) DESC)` is one of the cleanest patterns in analytics SQL.',
        },
      ],
    },
    disambiguationOptions: [
      {
        id: 'dis_w1',
        label: 'GROUP BY collapses rows to 1 per dept; OVER(PARTITION BY) keeps all individual rows and attaches the avg',
        mapsTo: 'correct',
      },
      {
        id: 'dis_w2',
        label: 'Window functions only sort rows without aggregating',
        mapsTo: 'm_window_only_sorts',
      },
    ],
    visualizerMode: 'group_window',
    visualizerPreset: 'group_vs_window',
  },
  {
    id: 'win_sql_2',
    subskill: 'windows',
    levelTarget: 4,
    kind: 'sql_write',
    title: 'Top earners per department without dropping ties',
    prompt:
      'In `employees`, Dev and Sanya TIE for 2nd place in Engineering (salary 140). Write a query returning `name`, `dept`, `salary`, and `dept_rank` (using `DENSE_RANK()`) for every employee whose `dept_rank <= 2`. Sort by `dept ASC, dept_rank ASC, name ASC`.',
    starterSql: `WITH ranked AS (\n  SELECT name, dept, salary,\n    DENSE_RANK() OVER (\n      \n    ) AS dept_rank\n  FROM employees\n)\nSELECT name, dept, salary, dept_rank\nFROM ranked\n`,
    expectedSql: `WITH ranked AS (SELECT name, dept, salary, DENSE_RANK() OVER (PARTITION BY dept ORDER BY salary DESC) AS dept_rank FROM employees) SELECT name, dept, salary, dept_rank FROM ranked WHERE dept_rank <= 2 ORDER BY dept ASC, dept_rank ASC, name ASC`,
    orderMatters: true,
    sqlChips: [
      'PARTITION BY dept ORDER BY salary DESC',
      'WHERE dept_rank <= 2',
      'ORDER BY dept ASC, dept_rank ASC, name ASC',
    ],
    rubricAtoms: [],
    misconceptions: [
      {
        id: 'm_no_partition',
        label: 'Forgot PARTITION BY dept so ranking ran across the whole company',
        reference: 'Omitted PARTITION BY dept',
        cues: [],
        diffSignature: 'missing_rows',
        probeAttempt1:
          'Check your output: Design and Analytics employees are missing! Without `PARTITION BY dept`, SQL ranked everyone across the whole company. How do you reset ranking inside each department?',
        probeAttempt2:
          'Put `PARTITION BY dept ORDER BY salary DESC` inside `OVER (...)`, then filter `WHERE dept_rank <= 2` in the outer SELECT.',
      },
    ],
    vagueProbe: 'Complete the CTE with `PARTITION BY dept ORDER BY salary DESC` and filter `WHERE dept_rank <= 2`.',
    genericProbeAttempt1:
      'Verify three pieces: `PARTITION BY dept`, `ORDER BY salary DESC`, and `WHERE dept_rank <= 2` in the outer query.',
    genericProbeAttempt2:
      'Inside OVER use `PARTITION BY dept ORDER BY salary DESC`, then finish with `WHERE dept_rank <= 2 ORDER BY dept ASC, dept_rank ASC, name ASC`.',
    directExplanation:
      'Wrapping `DENSE_RANK() OVER (PARTITION BY dept ORDER BY salary DESC)` inside a CTE lets you filter `WHERE dept_rank <= 2` cleanly after the window stage: keeping both Dev and Sanya on their 2nd-place tie.',
    visualizerMode: 'group_window',
    visualizerPreset: 'window_ties',
  },
  {
    id: 'win_running_total_3',
    subskill: 'windows',
    levelTarget: 5,
    kind: 'sql_write',
    title: 'Cumulative running revenue over time',
    prompt:
      'Compute a chronological running total of PAID orders: return `order_id`, `order_date`, `amount`, and `running_total` using `SUM(amount) OVER (ORDER BY order_date, order_id)`. Filter to `status = \'paid\'` and sort by `order_date ASC, order_id ASC`.',
    starterSql: `SELECT order_id, order_date, amount,\n  \nFROM orders\nWHERE status = 'paid'\n`,
    expectedSql: `SELECT order_id, order_date, amount, SUM(amount) OVER (ORDER BY order_date, order_id) AS running_total FROM orders WHERE status = 'paid' ORDER BY order_date ASC, order_id ASC`,
    orderMatters: true,
    sqlChips: [
      'SUM(amount) OVER (ORDER BY order_date, order_id) AS running_total',
      'ORDER BY order_date ASC, order_id ASC',
    ],
    rubricAtoms: [],
    misconceptions: [],
    vagueProbe: 'Add `SUM(amount) OVER (ORDER BY order_date, order_id) AS running_total` and run the query.',
    genericProbeAttempt1:
      'Without ORDER BY inside OVER(), `SUM(amount) OVER ()` gives the same grand total (6200) on every row. Add `ORDER BY order_date, order_id` inside `OVER(...)` to accumulate progressively!',
    genericProbeAttempt2:
      'Use `SUM(amount) OVER (ORDER BY order_date, order_id) AS running_total` and finish with `ORDER BY order_date ASC, order_id ASC`.',
    directExplanation:
      'Adding `ORDER BY` inside `SUM(amount) OVER (...)` turns a static partition sum into a running cumulative sum (defaulting to `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`). Including `order_id` as a tie-breaker keeps every row deterministic.',
    visualizerMode: 'group_window',
    visualizerPreset: 'group_vs_window',
  },
  // =========================================================================
  // PRODUCTION INTERVIEW DRILLS (ANTI-JOIN, SELF-JOIN, CASE PIVOT, LAG, CTE)
  // =========================================================================
  {
    id: 'null_coalesce_group_4',
    subskill: 'filtering_nulls',
    levelTarget: 4,
    kind: 'sql_write',
    title: 'Normalize NULL categories with COALESCE',
    prompt:
      'Group `orders` by `COALESCE(status, \'unknown\') AS clean_status` and return `clean_status` and `COUNT(*) AS order_count`, sorted by `order_count DESC, clean_status ASC`.',
    starterSql: `SELECT COALESCE(status, 'unknown') AS clean_status,\n  \nFROM orders\n`,
    expectedSql: `SELECT COALESCE(status, 'unknown') AS clean_status, COUNT(*) AS order_count FROM orders GROUP BY COALESCE(status, 'unknown') ORDER BY order_count DESC, clean_status ASC`,
    orderMatters: true,
    sqlChips: [
      'COUNT(*) AS order_count',
      "GROUP BY COALESCE(status, 'unknown')",
      'ORDER BY order_count DESC, clean_status ASC',
    ],
    rubricAtoms: [],
    misconceptions: [],
    vagueProbe: 'Add COUNT(*), GROUP BY COALESCE(status, \'unknown\'), and ORDER BY.',
    genericProbeAttempt1:
      'Make sure you group by the normalized expression `COALESCE(status, \'unknown\')` so order 105 cleanly reports `unknown` with count 1.',
    genericProbeAttempt2:
      'Use `COUNT(*) AS order_count`, `GROUP BY COALESCE(status, \'unknown\')`, and `ORDER BY order_count DESC, clean_status ASC`.',
    directExplanation:
      '`COALESCE(status, \'unknown\')` replaces NULL with a readable label before grouping, producing clean BI summaries without dropping NULL rows.',
    visualizerMode: 'null_matrix',
    visualizerPreset: 'is_null_fix',
  },
  {
    id: 'exec_sargable_sql_4',
    subskill: 'execution_order',
    levelTarget: 4,
    kind: 'sql_write',
    title: 'Rewrite a full scan into a sargable B-Tree range query',
    prompt:
      'Fetch `order_id` and `order_date` from `orders` for all February 2026 orders WITHOUT wrapping `order_date` in `STRFTIME()` or `SUBSTR()`. Sort by `order_id ASC`.',
    starterSql: `SELECT order_id, order_date\nFROM orders\nWHERE `,
    expectedSql: `SELECT order_id, order_date FROM orders WHERE order_date >= '2026-02-01' AND order_date < '2026-03-01' ORDER BY order_id ASC`,
    orderMatters: true,
    sqlChips: [
      "order_date >= '2026-02-01'",
      "AND order_date < '2026-03-01'",
      'ORDER BY order_id ASC',
    ],
    rubricAtoms: [],
    misconceptions: [],
    vagueProbe: 'Use a half-open range on bare `order_date` and sort by `order_id ASC`.',
    genericProbeAttempt1:
      'Remember our B-Tree rule: keep `order_date` completely bare on the left side using `>= \'2026-02-01\' AND order_date < \'2026-03-01\'`.',
    genericProbeAttempt2:
      'Combine `WHERE order_date >= \'2026-02-01\' AND order_date < \'2026-03-01\' ORDER BY order_id ASC`.',
    directExplanation:
      'Half-open date ranges (`>= \'2026-02-01\' AND < \'2026-03-01\'`) keep the indexed column bare for O(log N) B-Tree range scans and handle timestamps cleanly without leap-year bugs.',
    visualizerMode: 'index_scan',
    visualizerPreset: 'sargable_date',
  },
  {
    id: 'join_antijoin_sql_4',
    subskill: 'joins',
    levelTarget: 4,
    kind: 'sql_write',
    title: 'Anti-Join: Find customers with zero orders',
    prompt:
      'Use a `LEFT JOIN` anti-join pattern to return `c.customer_id` and `c.name` for every customer who has NEVER placed an order in `orders`.',
    starterSql: `SELECT c.customer_id, c.name\nFROM customers c\nLEFT JOIN orders o\n  ON c.customer_id = o.customer_id\n`,
    expectedSql: `SELECT c.customer_id, c.name FROM customers c LEFT JOIN orders o ON c.customer_id = o.customer_id WHERE o.order_id IS NULL`,
    orderMatters: false,
    sqlChips: ['WHERE o.order_id IS NULL', 'WHERE o.customer_id IS NULL'],
    rubricAtoms: [],
    misconceptions: [],
    vagueProbe: 'After LEFT JOIN, which column from `orders` is guaranteed to be NULL only for unmatched customers?',
    genericProbeAttempt1:
      'An unmatched customer like Kavya gets `NULL` in every right-table column. Filter on `WHERE o.order_id IS NULL`.',
    genericProbeAttempt2:
      'Add `WHERE o.order_id IS NULL` right after the `LEFT JOIN` to isolate customers with zero matching rows.',
    directExplanation:
      'The `LEFT JOIN ... WHERE right_pk IS NULL` anti-join keeps only left rows that found zero matches on the right. Always test the right table primary key (`o.order_id IS NULL`), never a nullable column like `o.status`.',
    visualizerMode: 'join_pipeline',
    visualizerPreset: 'left_on_fix',
  },
  {
    id: 'join_selfjoin_sql_5',
    subskill: 'joins',
    levelTarget: 5,
    kind: 'sql_write',
    title: 'Self-Join: Map every employee to their manager',
    prompt:
      'Return `e.name AS employee` and `m.name AS manager` for ALL 6 employees in `employees`, including CEO Ananya whose `manager_id` is NULL. Sort by `e.emp_id ASC`.',
    starterSql: `SELECT e.name AS employee, m.name AS manager\nFROM employees e\n`,
    expectedSql: `SELECT e.name AS employee, m.name AS manager FROM employees e LEFT JOIN employees m ON e.manager_id = m.emp_id ORDER BY e.emp_id ASC`,
    orderMatters: true,
    sqlChips: [
      'LEFT JOIN employees m',
      'ON e.manager_id = m.emp_id',
      'ORDER BY e.emp_id ASC',
    ],
    rubricAtoms: [],
    misconceptions: [
      {
        id: 'm_inner_self_join',
        label: 'Used INNER JOIN and dropped CEO Ananya',
        reference: 'Used INNER JOIN on self-join',
        cues: [],
        diffSignature: 'dropped_unmatched_left',
        probeAttempt1:
          'Look at your result: CEO Ananya disappeared because her `manager_id` is NULL! Which join type preserves Ananya while matching everyone else to their manager?',
        probeAttempt2:
          'Switch to `LEFT JOIN employees m ON e.manager_id = m.emp_id` so Ananya stays with `manager = NULL`.',
      },
    ],
    vagueProbe: 'Join `employees e` to `employees m` with a LEFT JOIN on `e.manager_id = m.emp_id`.',
    genericProbeAttempt1:
      'Check both join direction (`e.manager_id = m.emp_id`) and join type (`LEFT JOIN` so Ananya is not dropped).',
    genericProbeAttempt2:
      'Use `LEFT JOIN employees m ON e.manager_id = m.emp_id ORDER BY e.emp_id ASC`.',
    directExplanation:
      'A self-join aliases the same table twice (`employees e` and `employees m`). Using `LEFT JOIN` ensures root nodes like CEO Ananya (`manager_id IS NULL`) remain in the hierarchy.',
    visualizerMode: 'join_pipeline',
    visualizerPreset: 'left_on_fix',
  },
  {
    id: 'group_conditional_agg_4',
    subskill: 'grouping',
    levelTarget: 5,
    kind: 'sql_write',
    title: 'Conditional Aggregation: Paid vs Non-Paid pivot',
    prompt:
      'For every customer in `customers`, return `c.name`, `SUM(CASE WHEN o.status = \'paid\' THEN 1 ELSE 0 END) AS paid_cnt`, and `SUM(CASE WHEN o.order_id IS NOT NULL AND (o.status != \'paid\' OR o.status IS NULL) THEN 1 ELSE 0 END) AS other_cnt`. Sort by `c.customer_id ASC`.',
    starterSql: `SELECT c.name,\n  SUM(CASE WHEN o.status = 'paid' THEN 1 ELSE 0 END) AS paid_cnt,\n  \nFROM customers c\nLEFT JOIN orders o ON c.customer_id = o.customer_id\n`,
    expectedSql: `SELECT c.name, SUM(CASE WHEN o.status = 'paid' THEN 1 ELSE 0 END) AS paid_cnt, SUM(CASE WHEN o.order_id IS NOT NULL AND (o.status != 'paid' OR o.status IS NULL) THEN 1 ELSE 0 END) AS other_cnt FROM customers c LEFT JOIN orders o ON c.customer_id = o.customer_id GROUP BY c.customer_id, c.name ORDER BY c.customer_id ASC`,
    orderMatters: true,
    sqlChips: [
      "SUM(CASE WHEN o.order_id IS NOT NULL AND (o.status != 'paid' OR o.status IS NULL) THEN 1 ELSE 0 END) AS other_cnt",
      'GROUP BY c.customer_id, c.name',
      'ORDER BY c.customer_id ASC',
    ],
    rubricAtoms: [],
    misconceptions: [],
    vagueProbe: 'Complete the second conditional SUM, GROUP BY customer, and sort by customer_id.',
    genericProbeAttempt1:
      'Watch Rohan (order 105, status NULL) and Kavya (no order): Kavya should get `other_cnt = 0` while Rohan gets `other_cnt = 1`!',
    genericProbeAttempt2:
      'Include `o.order_id IS NOT NULL AND (o.status != \'paid\' OR o.status IS NULL)` inside the second `CASE WHEN`, then `GROUP BY c.customer_id, c.name ORDER BY c.customer_id ASC`.',
    directExplanation:
      'Conditional aggregation (`SUM(CASE WHEN ... THEN 1 ELSE 0 END)`) pivots multiple metrics in a single table scan without writing multiple subqueries.',
    visualizerMode: 'group_window',
    visualizerPreset: 'group_vs_window',
  },
  {
    id: 'subq_above_dept_avg_4',
    subskill: 'subqueries',
    levelTarget: 5,
    kind: 'sql_write',
    title: 'Interview Classic: Employees earning above department average',
    prompt:
      'Return `name`, `dept`, and `salary` for every employee in `employees` whose `salary` is strictly greater than the average salary of their OWN department. Sort by `name ASC`.',
    starterSql: `WITH dept_avg AS (\n  SELECT dept, AVG(salary) AS avg_sal\n  FROM employees\n  GROUP BY dept\n)\nSELECT e.name, e.dept, e.salary\nFROM employees e\n`,
    expectedSql: `WITH dept_avg AS (SELECT dept, AVG(salary) AS avg_sal FROM employees GROUP BY dept) SELECT e.name, e.dept, e.salary FROM employees e JOIN dept_avg d ON e.dept = d.dept WHERE e.salary > d.avg_sal ORDER BY e.name ASC`,
    orderMatters: true,
    sqlChips: [
      'JOIN dept_avg d ON e.dept = d.dept',
      'WHERE e.salary > d.avg_sal',
      'ORDER BY e.name ASC',
    ],
    rubricAtoms: [],
    misconceptions: [],
    vagueProbe: 'Join `employees e` to `dept_avg d` on `dept` and filter `e.salary > d.avg_sal`.',
    genericProbeAttempt1:
      'In Engineering avg is 153.3 (Ananya 180 passes), in Design avg is 112.5 (Kabir 120 passes), in Analytics avg is 130 (Arjun ties, not strictly greater).',
    genericProbeAttempt2:
      'Add `JOIN dept_avg d ON e.dept = d.dept WHERE e.salary > d.avg_sal ORDER BY e.name ASC`.',
    directExplanation:
      'Staging department averages in a CTE (`WITH dept_avg AS (...)`) keeps grain separation crystal clear and avoids running a correlated subquery per row.',
    visualizerMode: 'group_window',
    visualizerPreset: 'group_vs_window',
  },
  {
    id: 'win_lag_delta_5',
    subskill: 'windows',
    levelTarget: 5,
    kind: 'sql_write',
    title: 'Order-over-Order Revenue Delta with LAG()',
    prompt:
      'For all PAID orders chronologically (`order_date, order_id`), return `order_id`, `amount`, and `delta` (`amount - LAG(amount) OVER (ORDER BY order_date, order_id)`). Sort by `order_date ASC, order_id ASC`.',
    starterSql: `SELECT order_id, amount,\n  \nFROM orders\nWHERE status = 'paid'\n`,
    expectedSql: `SELECT order_id, amount, amount - LAG(amount) OVER (ORDER BY order_date, order_id) AS delta FROM orders WHERE status = 'paid' ORDER BY order_date ASC, order_id ASC`,
    orderMatters: true,
    sqlChips: [
      'amount - LAG(amount) OVER (ORDER BY order_date, order_id) AS delta',
      'ORDER BY order_date ASC, order_id ASC',
    ],
    rubricAtoms: [],
    misconceptions: [],
    vagueProbe: 'Use `amount - LAG(amount) OVER (ORDER BY order_date, order_id) AS delta` and sort chronologically.',
    genericProbeAttempt1:
      'Notice the first paid order (101) has no previous order, so `LAG(amount)` naturally returns `NULL` and `1200 - NULL` yields `NULL`.',
    genericProbeAttempt2:
      'Complete with `amount - LAG(amount) OVER (ORDER BY order_date, order_id) AS delta` and `ORDER BY order_date ASC, order_id ASC`.',
    directExplanation:
      '`LAG(col) OVER (ORDER BY ...)` peeks at the preceding row without any self-join, making period-over-period growth and funnel analysis effortless.',
    visualizerMode: 'group_window',
    visualizerPreset: 'group_vs_window',
  },
]

export function getDailyChallengeCard(dateStr: string): QuestionCard {
  const dailyPool = QUESTION_BANK.filter((q) => q.kind === 'sql_write' || q.levelTarget >= 4)
  let hash = 0
  for (let i = 0; i < dateStr.length; i++) {
    hash = (hash * 31 + dateStr.charCodeAt(i)) >>> 0
  }
  return dailyPool[hash % dailyPool.length] ?? QUESTION_BANK[0]
}

export const CAPSTONE_QUESTION: QuestionCard = {
  id: 'capstone_final_sql',
  subskill: 'windows',
  levelTarget: 5,
  kind: 'sql_write',
  isCapstone: true,
  title: 'Final Capstone: Multi-skill SQL synthesis',
  prompt:
    'Combine LEFT JOIN, NULL-safe aggregation, GROUP BY, and Window Ranking: for ALL 6 customers, compute `paid_total` (total amount of \'paid\' orders, showing `0` for customers with none) and their overall `spend_rank` using `DENSE_RANK() OVER (ORDER BY paid_total DESC)`. Return `name`, `paid_total`, `spend_rank` ordered by `spend_rank ASC, name ASC`.',
  starterSql: `WITH customer_spend AS (\n  SELECT c.name,\n    COALESCE(SUM(o.amount), 0) AS paid_total\n  FROM customers c\n  LEFT JOIN orders o\n    ON c.customer_id = o.customer_id\n    AND o.status = 'paid'\n  GROUP BY c.customer_id, c.name\n)\nSELECT name, paid_total,\n  \nFROM customer_spend\n`,
  expectedSql: `WITH customer_spend AS (SELECT c.name, COALESCE(SUM(o.amount), 0) AS paid_total FROM customers c LEFT JOIN orders o ON c.customer_id = o.customer_id AND o.status = 'paid' GROUP BY c.customer_id, c.name) SELECT name, paid_total, DENSE_RANK() OVER (ORDER BY paid_total DESC) AS spend_rank FROM customer_spend ORDER BY spend_rank ASC, name ASC`,
  orderMatters: true,
  sqlChips: [
    'DENSE_RANK() OVER (ORDER BY paid_total DESC) AS spend_rank',
    'ORDER BY spend_rank ASC, name ASC',
  ],
  rubricAtoms: [],
  misconceptions: [],
  vagueProbe: 'Add the DENSE_RANK() window function and ORDER BY clause, then click Run SQL.',
  genericProbeAttempt1:
    'Check that all 6 customers appear (Aarav: 2000 rank 1, Meera & Priya: 1500 rank 2, Vikram: 1200 rank 3, Kavya & Rohan: 0 rank 4).',
  genericProbeAttempt2:
    'Use `DENSE_RANK() OVER (ORDER BY paid_total DESC) AS spend_rank` and `ORDER BY spend_rank ASC, name ASC`.',
  directExplanation:
    'This capstone synthesizes every subskill: `LEFT JOIN ... ON ... AND o.status = \'paid\'` keeps zero-order customers, `COALESCE(SUM(o.amount), 0)` resolves NULL sums to 0, and `DENSE_RANK() OVER (ORDER BY paid_total DESC)` ranks ties cleanly without gaps.',
  visualizerMode: 'join_pipeline',
  visualizerPreset: 'left_on_fix',
}

export const ALL_QUESTIONS_BY_ID: Record<string, QuestionCard> = [
  ...DIAGNOSTIC_QUESTIONS,
  ...QUESTION_BANK,
  CAPSTONE_QUESTION,
].reduce(
  (acc, q) => {
    acc[q.id] = q
    return acc
  },
  {} as Record<string, QuestionCard>,
)
