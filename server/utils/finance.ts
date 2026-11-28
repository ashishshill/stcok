import { all, get } from './db'
import { getSetting, paymentMethods } from './settings'

/** Build " AND col>=? AND col<=?" fragment for an optional date range. */
export function rng(col: string, from?: string, to?: string) {
  let sql = ''; const p: any[] = []
  if (from) { sql += ` AND ${col}>=?`; p.push(from) }
  if (to) { sql += ` AND ${col}<=?`; p.push(to) }
  return { sql, p }
}
const n = (v: any) => Number(v || 0)

export function expensesByCategory(from?: string, to?: string) {
  const r = rng('date', from, to)
  return all<any>(`SELECT category, COUNT(*) count, SUM(amount) total FROM expenses WHERE 1=1${r.sql} GROUP BY category ORDER BY total DESC`, ...r.p)
}

/** Core profit numbers for a date range (delivered sales only, see project semantics). */
export function summary(from?: string, to?: string) {
  const s = rng('s.date', from, to)
  const sales = get<any>(`SELECT COUNT(*) n, COALESCE(SUM(s.total),0) gross, COALESCE(SUM(s.total-s.tax),0) net, COALESCE(SUM(s.tax),0) tax FROM sales s WHERE s.status='delivered'${s.sql}`, ...s.p)
  const cogs = n(get<any>(`SELECT COALESCE(SUM(si.qty*si.cost),0) v FROM sale_items si JOIN sales s ON s.id=si.sale_id WHERE s.status='delivered'${s.sql}`, ...s.p)?.v)
  const r = rng('date', from, to)
  const ret = get<any>(`SELECT COALESCE(SUM(adjustment),0) adj, COALESCE(SUM(cogs_adjustment),0) cadj FROM returns WHERE 1=1${r.sql}`, ...r.p)
  const m = rng('date', from, to)
  const losses = n(get<any>(`SELECT COALESCE(SUM(-qty*COALESCE(unit_cost,0)),0) v FROM stock_movements WHERE type IN ('damaged','lost') AND COALESCE(ref_type,'')<>'return'${m.sql}`, ...m.p)?.v)
  const expenses = n(get<any>(`SELECT COALESCE(SUM(amount),0) v FROM expenses WHERE 1=1${r.sql}`, ...r.p)?.v)
  const revenue = n(sales.net) + n(ret.adj)
  const totalCogs = cogs + n(ret.cadj)
  const gross = revenue - totalCogs
  return {
    sales_count: n(sales.n), total_sales: n(sales.gross), tax: n(sales.tax), sales_net: n(sales.net), returns_adjustment: n(ret.adj),
    revenue, cogs: totalCogs, gross_profit: gross, expenses, stock_losses: losses, net_profit: gross - expenses - losses,
    margin: revenue ? ((gross - expenses - losses) / revenue) * 100 : 0
  }
}

export function balances() {
  return paymentMethods().map((m) => {
    const opening = n(getSetting('opening_' + m, '0'))
    const pay = n(get<any>('SELECT COALESCE(SUM(amount),0) v FROM payments WHERE method=?', m)?.v)
    const sup = n(get<any>('SELECT COALESCE(SUM(amount),0) v FROM supplier_payments WHERE method=?', m)?.v)
    const exp = n(get<any>('SELECT COALESCE(SUM(amount),0) v FROM expenses WHERE method=?', m)?.v)
    const trx = n(get<any>('SELECT COALESCE(SUM(amount),0) v FROM transactions WHERE account=?', m)?.v)
    return { method: m, opening, received: pay, supplier_paid: sup, expenses: exp, transactions: trx, balance: opening + pay - sup - exp + trx }
  })
}
export function receivables() {
  const a = n(get<any>('SELECT COALESCE(SUM(CASE WHEN due>0 THEN due END),0) v FROM v_customer_due')?.v)
  const b = n(get<any>('SELECT COALESCE(SUM(CASE WHEN due>0 THEN due END),0) v FROM v_sales WHERE customer_id IS NULL')?.v)
  return a + b
}
export const payables = () => n(get<any>('SELECT COALESCE(SUM(CASE WHEN due>0 THEN due END),0) v FROM v_supplier_due')?.v)
export const stockValue = () => n(get<any>('SELECT COALESCE(SUM(v.stock*p.purchase_price),0) v FROM variants v JOIN products p ON p.id=v.product_id WHERE v.archived=0 AND p.archived=0')?.v)
export const lowStockThreshold = () => n(getSetting('low_stock_threshold', '5'))

export function pnl(from?: string, to?: string) {
  const s = summary(from, to)
  const cats = expensesByCategory(from, to)
  return { ...s, expense_categories: cats }
}
export const stripTag = (note?: string | null) => (note || '').replace(/\|t=[a-z0-9]+$/, '')

export function ledger(account?: string, from?: string, to?: string) {
  const rows = all<any>(`
    SELECT * FROM (
      SELECT p.date, p.created_at, 1 src, p.id, p.method account, p.amount,
        CASE WHEN p.amount<0 THEN 'Refund' ELSE 'Customer payment' END type,
        COALESCE(s.invoice_no,'') || CASE WHEN p.note IS NOT NULL AND p.note<>'' THEN ' ' || p.note ELSE '' END note
      FROM payments p LEFT JOIN sales s ON s.id=p.sale_id
      UNION ALL SELECT sp.date, sp.created_at, 2, sp.id, sp.method, -sp.amount, 'Supplier payment', COALESCE(su.name,'') || CASE WHEN sp.note IS NOT NULL AND sp.note<>'' THEN ' ' || sp.note ELSE '' END FROM supplier_payments sp LEFT JOIN suppliers su ON su.id=sp.supplier_id
      UNION ALL SELECT e.date, e.created_at, 3, e.id, e.method, -e.amount, 'Expense: ' || e.category, COALESCE(e.note,'') FROM expenses e
      UNION ALL SELECT t.date, t.created_at, 4, t.id, t.account, t.amount, t.type, COALESCE(t.note,'') FROM transactions t
    ) ORDER BY date, created_at, src, id`)
  const methods = paymentMethods()
  const open: Record<string, number> = Object.fromEntries(methods.map(m => [m, n(getSetting('opening_' + m, '0'))]))
  let running = account ? (open[account] || 0) : Object.values(open).reduce((a, b) => a + b, 0)
  const out: any[] = []
  for (const r of rows) {
    if (account && r.account !== account) continue
    running += r.amount
    if (from && r.date < from) continue
    if (to && r.date > to) continue
    out.push({ ...r, note: stripTag(r.note), income: r.amount > 0 ? r.amount : 0, expense: r.amount < 0 ? -r.amount : 0, balance: running })
  }
  return { opening: account ? open[account] || 0 : Object.values(open).reduce((a, b) => a + b, 0), rows: out }
}
