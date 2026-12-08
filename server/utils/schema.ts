// Full database schema. SQLite via Node's built-in `node:sqlite` (no native deps, free).
export const SCHEMA = `
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL, name TEXT, password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'sales', active INTEGER NOT NULL DEFAULT 1,
  must_change_password INTEGER NOT NULL DEFAULT 0, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP, expires_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS login_history(id INTEGER PRIMARY KEY, user_id INTEGER, username TEXT, success INTEGER, ip TEXT, user_agent TEXT, at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS activity_logs(id INTEGER PRIMARY KEY, user_id INTEGER, username TEXT, method TEXT, path TEXT, summary TEXT, at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS error_logs(id INTEGER PRIMARY KEY, message TEXT, stack TEXT, path TEXT, at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS upload_files(name TEXT PRIMARY KEY, size INTEGER NOT NULL, data BLOB NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP); -- used on Cloudflare (no disk)

CREATE TABLE IF NOT EXISTS categories(id INTEGER PRIMARY KEY, name TEXT UNIQUE NOT NULL);
CREATE TABLE IF NOT EXISTS brands(id INTEGER PRIMARY KEY, name TEXT UNIQUE NOT NULL);
CREATE TABLE IF NOT EXISTS products(
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, sku TEXT UNIQUE, barcode TEXT,
  category_id INTEGER, brand_id INTEGER, description TEXT, images TEXT NOT NULL DEFAULT '[]',
  purchase_price REAL NOT NULL DEFAULT 0, selling_price REAL NOT NULL DEFAULT 0, discount_price REAL,
  status TEXT NOT NULL DEFAULT 'available', archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS variants(
  id INTEGER PRIMARY KEY, product_id INTEGER NOT NULL, color TEXT NOT NULL DEFAULT '', size TEXT NOT NULL DEFAULT '',
  sku TEXT, barcode TEXT, stock INTEGER NOT NULL DEFAULT 0, reserved INTEGER NOT NULL DEFAULT 0,
  archived INTEGER NOT NULL DEFAULT 0, UNIQUE(product_id, color, size));
CREATE INDEX IF NOT EXISTS idx_variants_product ON variants(product_id);
CREATE TABLE IF NOT EXISTS stock_movements(
  id INTEGER PRIMARY KEY, variant_id INTEGER NOT NULL,
  type TEXT NOT NULL, -- opening|stock_in|stock_out|adjustment|damaged|lost|return|purchase|purchase_return|sale|sale_reverse|exchange_out|verification
  qty INTEGER NOT NULL, -- signed effect on stock
  balance_after INTEGER, unit_cost REAL, ref_type TEXT, ref_id INTEGER, note TEXT, user_id INTEGER,
  date TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS idx_mov_variant ON stock_movements(variant_id);
CREATE INDEX IF NOT EXISTS idx_mov_date ON stock_movements(date);

CREATE TABLE IF NOT EXISTS suppliers(id INTEGER PRIMARY KEY, name TEXT NOT NULL, phone TEXT, address TEXT, email TEXT, notes TEXT, active INTEGER NOT NULL DEFAULT 1, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS purchases(
  id INTEGER PRIMARY KEY, invoice_no TEXT UNIQUE, supplier_id INTEGER, date TEXT NOT NULL,
  shipping REAL NOT NULL DEFAULT 0, additional REAL NOT NULL DEFAULT 0, subtotal REAL NOT NULL DEFAULT 0, total REAL NOT NULL DEFAULT 0,
  note TEXT, created_by INTEGER, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS purchase_items(id INTEGER PRIMARY KEY, purchase_id INTEGER NOT NULL, variant_id INTEGER NOT NULL, qty INTEGER NOT NULL, price REAL NOT NULL, landed_cost REAL);
CREATE TABLE IF NOT EXISTS purchase_returns(id INTEGER PRIMARY KEY, purchase_id INTEGER NOT NULL, date TEXT NOT NULL, amount REAL NOT NULL DEFAULT 0, note TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS purchase_return_items(id INTEGER PRIMARY KEY, return_id INTEGER NOT NULL, variant_id INTEGER NOT NULL, qty INTEGER NOT NULL, price REAL NOT NULL);
CREATE TABLE IF NOT EXISTS supplier_payments(id INTEGER PRIMARY KEY, supplier_id INTEGER NOT NULL, purchase_id INTEGER, amount REAL NOT NULL, method TEXT NOT NULL DEFAULT 'cash', date TEXT NOT NULL, note TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP);

CREATE TABLE IF NOT EXISTS customers(id INTEGER PRIMARY KEY, name TEXT NOT NULL, phone TEXT, address TEXT, email TEXT, type TEXT NOT NULL DEFAULT 'regular', notes TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
-- sales = POS sales AND orders. kind='pos' (walk-in sale, status delivered at once) | 'order' (full order workflow)
-- status: pending|confirmed|processing|ready|shipped|delivered|cancelled|returned
CREATE TABLE IF NOT EXISTS sales(
  id INTEGER PRIMARY KEY, invoice_no TEXT UNIQUE, kind TEXT NOT NULL DEFAULT 'pos', customer_id INTEGER,
  customer_name TEXT, customer_phone TEXT, customer_address TEXT, date TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'pos', -- pos|facebook|instagram|whatsapp|direct
  is_preorder INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'delivered',
  subtotal REAL NOT NULL DEFAULT 0, discount REAL NOT NULL DEFAULT 0, coupon_code TEXT,
  delivery_charge REAL NOT NULL DEFAULT 0, tax REAL NOT NULL DEFAULT 0, total REAL NOT NULL DEFAULT 0,
  tracking_no TEXT, courier TEXT, campaign_id INTEGER, notes TEXT, created_by INTEGER,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS idx_sales_date ON sales(date);
CREATE INDEX IF NOT EXISTS idx_sales_customer ON sales(customer_id);
CREATE TABLE IF NOT EXISTS sale_items(id INTEGER PRIMARY KEY, sale_id INTEGER NOT NULL, variant_id INTEGER NOT NULL, name TEXT, color TEXT, size TEXT, qty INTEGER NOT NULL, price REAL NOT NULL, cost REAL NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS idx_sale_items_sale ON sale_items(sale_id);
-- amount signed: positive = money received, negative = refund. sale_id NULL = general due collection from customer
CREATE TABLE IF NOT EXISTS payments(id INTEGER PRIMARY KEY, sale_id INTEGER, customer_id INTEGER, amount REAL NOT NULL, method TEXT NOT NULL DEFAULT 'cash', kind TEXT NOT NULL DEFAULT 'payment', date TEXT NOT NULL, note TEXT, created_by INTEGER, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS idx_payments_sale ON payments(sale_id);
-- returns & exchanges. adjustment = revenue change (value of items out - value of items in), negative for plain returns
CREATE TABLE IF NOT EXISTS returns(id INTEGER PRIMARY KEY, sale_id INTEGER NOT NULL, customer_id INTEGER, kind TEXT NOT NULL DEFAULT 'return', -- return|size_exchange|color_exchange|product_exchange
  reason TEXT, date TEXT NOT NULL, adjustment REAL NOT NULL DEFAULT 0, cogs_adjustment REAL NOT NULL DEFAULT 0, refund_amount REAL NOT NULL DEFAULT 0, refund_method TEXT, note TEXT, created_by INTEGER, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS return_items(id INTEGER PRIMARY KEY, return_id INTEGER NOT NULL, variant_id INTEGER NOT NULL, direction TEXT NOT NULL, -- in (from customer) | out (to customer)
  qty INTEGER NOT NULL, price REAL NOT NULL, cost REAL NOT NULL DEFAULT 0, condition TEXT NOT NULL DEFAULT 'restock'); -- restock|damaged

CREATE TABLE IF NOT EXISTS order_events(id INTEGER PRIMARY KEY, sale_id INTEGER NOT NULL, status TEXT, note TEXT, user_id INTEGER, at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS expense_categories(id INTEGER PRIMARY KEY, name TEXT UNIQUE NOT NULL);
CREATE TABLE IF NOT EXISTS expenses(id INTEGER PRIMARY KEY, category TEXT NOT NULL, amount REAL NOT NULL, date TEXT NOT NULL, method TEXT NOT NULL DEFAULT 'cash', campaign_id INTEGER, note TEXT, created_by INTEGER, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
-- manual account transactions (deposit, withdraw, transfer legs, owner capital, other income). amount signed effect on account (= payment method)
CREATE TABLE IF NOT EXISTS transactions(id INTEGER PRIMARY KEY, account TEXT NOT NULL, amount REAL NOT NULL, type TEXT NOT NULL, note TEXT, date TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS campaigns(id INTEGER PRIMARY KEY, name TEXT NOT NULL, platform TEXT NOT NULL DEFAULT 'facebook', start_date TEXT, end_date TEXT, budget REAL NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'active', notes TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS coupons(id INTEGER PRIMARY KEY, code TEXT UNIQUE NOT NULL, type TEXT NOT NULL DEFAULT 'percent', value REAL NOT NULL, min_amount REAL NOT NULL DEFAULT 0, max_uses INTEGER, used INTEGER NOT NULL DEFAULT 0, start_date TEXT, end_date TEXT, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS offers(id INTEGER PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL DEFAULT 'percent', value REAL NOT NULL, start_date TEXT, end_date TEXT, active INTEGER NOT NULL DEFAULT 1, description TEXT);
CREATE TABLE IF NOT EXISTS product_media(id INTEGER PRIMARY KEY, product_id INTEGER NOT NULL, drive_id TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'image', name TEXT, mime TEXT, size INTEGER, sort INTEGER NOT NULL DEFAULT 0, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS idx_media_product ON product_media(product_id);
CREATE TABLE IF NOT EXISTS drive_auth(id INTEGER PRIMARY KEY CHECK (id=1), refresh_token TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS backups(id INTEGER PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'manual', size INTEGER, note TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP);

DROP VIEW IF EXISTS v_sales;
CREATE VIEW v_sales AS
SELECT s.*,
  COALESCE((SELECT SUM(amount) FROM payments p WHERE p.sale_id = s.id),0) AS paid,
  COALESCE((SELECT SUM(adjustment) FROM returns r WHERE r.sale_id = s.id),0) AS return_adj,
  CASE WHEN s.status IN ('cancelled','returned') THEN 0
       ELSE s.total + COALESCE((SELECT SUM(adjustment) FROM returns r WHERE r.sale_id = s.id),0) - COALESCE((SELECT SUM(amount) FROM payments p WHERE p.sale_id = s.id),0) END AS due
FROM sales s;
DROP VIEW IF EXISTS v_purchases;
CREATE VIEW v_purchases AS
SELECT p.*,
  COALESCE((SELECT SUM(amount) FROM supplier_payments sp WHERE sp.purchase_id = p.id),0) AS paid,
  COALESCE((SELECT SUM(amount) FROM purchase_returns pr WHERE pr.purchase_id = p.id),0) AS return_amount,
  p.total - COALESCE((SELECT SUM(amount) FROM purchase_returns pr WHERE pr.purchase_id = p.id),0) - COALESCE((SELECT SUM(amount) FROM supplier_payments sp WHERE sp.purchase_id = p.id),0) AS due
FROM purchases p;
-- supplier balance: net purchases - all payments (incl. general payments not tied to a purchase)
DROP VIEW IF EXISTS v_supplier_due;
CREATE VIEW v_supplier_due AS
SELECT s.id AS supplier_id,
  COALESCE((SELECT SUM(total) FROM purchases WHERE supplier_id = s.id),0)
   - COALESCE((SELECT SUM(pr.amount) FROM purchase_returns pr JOIN purchases p ON p.id = pr.purchase_id WHERE p.supplier_id = s.id),0) AS total_purchases,
  COALESCE((SELECT SUM(amount) FROM supplier_payments WHERE supplier_id = s.id),0) AS total_payments,
  COALESCE((SELECT SUM(total) FROM purchases WHERE supplier_id = s.id),0)
   - COALESCE((SELECT SUM(pr.amount) FROM purchase_returns pr JOIN purchases p ON p.id = pr.purchase_id WHERE p.supplier_id = s.id),0)
   - COALESCE((SELECT SUM(amount) FROM supplier_payments WHERE supplier_id = s.id),0) AS due
FROM suppliers s;
-- customer due: dues on live sales minus general (unlinked) collections
DROP VIEW IF EXISTS v_customer_due;
CREATE VIEW v_customer_due AS
SELECT c.id AS customer_id,
  COALESCE((SELECT SUM(due) FROM v_sales WHERE customer_id = c.id),0)
   - COALESCE((SELECT SUM(amount) FROM payments WHERE customer_id = c.id AND sale_id IS NULL),0) AS due
FROM customers c;
`
