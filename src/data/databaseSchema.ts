export const DATABASE_SEED_SQL = `
CREATE TABLE customers (
  customer_id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  city TEXT NOT NULL,
  tier TEXT NOT NULL
);

INSERT INTO customers (customer_id, name, city, tier) VALUES
  (1, 'Aarav', 'Bengaluru', 'Pro'),
  (2, 'Priya', 'Mumbai', 'Pro'),
  (3, 'Rohan', 'Bengaluru', 'Free'),
  (4, 'Kavya', 'Delhi', 'Pro'),
  (5, 'Vikram', 'Mumbai', 'Free'),
  (6, 'Meera', 'Pune', 'Pro');

CREATE TABLE orders (
  order_id INTEGER PRIMARY KEY,
  customer_id INTEGER NOT NULL,
  amount INTEGER NOT NULL,
  status TEXT,
  order_date TEXT NOT NULL,
  FOREIGN KEY (customer_id) REFERENCES customers(customer_id)
);

INSERT INTO orders (order_id, customer_id, amount, status, order_date) VALUES
  (101, 1, 1200, 'paid', '2026-01-04'),
  (102, 1, 800, 'paid', '2026-01-12'),
  (103, 2, 1500, 'paid', '2026-01-15'),
  (104, 2, 600, 'refunded', '2026-01-20'),
  (105, 3, 900, NULL, '2026-02-01'),
  (106, 5, 1200, 'paid', '2026-02-05'),
  (107, 6, 1500, 'paid', '2026-02-11'),
  (108, 6, 400, 'pending', '2026-02-14');

CREATE TABLE order_items (
  item_id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL,
  product TEXT NOT NULL,
  qty INTEGER NOT NULL,
  unit_price INTEGER NOT NULL
);

INSERT INTO order_items (item_id, order_id, product, qty, unit_price) VALUES
  (1, 101, 'Mechanical Keyboard', 1, 800),
  (2, 101, 'USB-C Hub', 1, 400),
  (3, 102, 'Desk Mat', 2, 400),
  (4, 103, 'Monitor Stand', 1, 1500),
  (5, 105, 'Webcam', 1, 900),
  (6, 106, 'Laptop Riser', 1, 1200),
  (7, 107, 'Noise-Canceling Earbuds', 1, 1500);

CREATE TABLE employees (
  emp_id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  dept TEXT NOT NULL,
  salary INTEGER NOT NULL,
  manager_id INTEGER
);

INSERT INTO employees (emp_id, name, dept, salary, manager_id) VALUES
  (10, 'Ananya', 'Engineering', 180, NULL),
  (11, 'Dev', 'Engineering', 140, 10),
  (12, 'Sanya', 'Engineering', 140, 10),
  (13, 'Kabir', 'Design', 120, 10),
  (14, 'Neha', 'Design', 105, 13),
  (15, 'Arjun', 'Analytics', 130, 10);
`

export interface TableSchemaDoc {
  name: string
  description: string
  columns: { name: string; type: string; note?: string }[]
}

export const SCHEMA_DOCS: TableSchemaDoc[] = [
  {
    name: 'customers',
    description: '6 users across Indian cities. Kavya (id 4) has zero orders.',
    columns: [
      { name: 'customer_id', type: 'INT PK' },
      { name: 'name', type: 'TEXT' },
      { name: 'city', type: 'TEXT' },
      { name: 'tier', type: 'TEXT', note: 'Pro or Free' },
    ],
  },
  {
    name: 'orders',
    description: '8 orders. Order 105 (Rohan) has status = NULL.',
    columns: [
      { name: 'order_id', type: 'INT PK' },
      { name: 'customer_id', type: 'INT FK' },
      { name: 'amount', type: 'INT' },
      { name: 'status', type: 'TEXT', note: 'paid, refunded, pending, or NULL' },
      { name: 'order_date', type: 'TEXT' },
    ],
  },
  {
    name: 'order_items',
    description: 'Line items per order. Order 101 has 2 items (classic join fan-out).',
    columns: [
      { name: 'item_id', type: 'INT PK' },
      { name: 'order_id', type: 'INT FK' },
      { name: 'product', type: 'TEXT' },
      { name: 'qty', type: 'INT' },
      { name: 'unit_price', type: 'INT' },
    ],
  },
  {
    name: 'employees',
    description: '6 team members. Ananya has manager_id = NULL; Dev and Sanya tie at 140.',
    columns: [
      { name: 'emp_id', type: 'INT PK' },
      { name: 'name', type: 'TEXT' },
      { name: 'dept', type: 'TEXT' },
      { name: 'salary', type: 'INT' },
      { name: 'manager_id', type: 'INT', note: 'Nullable self-FK' },
    ],
  },
]
