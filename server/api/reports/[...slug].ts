import { defineApi, qs, bad } from '../../utils/api'
import { all } from '../../utils/db'
import { rng, pnl } from '../../utils/finance'
import { paymentMethods } from '../../utils/settings'

type Col = { key: string; label: string }
type Report = { title: string; cols: Col[]; rows: any[]; totals?: Record<string, any>; note?: string; sections?: { title: string; cols: Col[]; rows: any[] }[] }
const NOTE = 'Sales reports count delivered sales only (cancelled, returned and in-progress orders are excluded). Revenue = total minus tax.'
const sum = (rows: any[], keys: string[]) => Object.fromEntries(keys.map(k => [k, rows.reduce((a, r) => a + (Number(r[k]) || 0), 0)]))
const COGS = '(SELECT COALESCE(SUM(qty*cost),0) FROM sale_items WHERE sale_id=s.id)'

function period(title: string, expr: string, labelName: string, from?: string, to?: string): Report {
  const d = rng('s.date', from, to)
  const rows = all<any>(`SELECT ${expr} period, COUNT(*) orders, SUM(s.total) gross, SUM(s.discount) discount, SUM(s.delivery_charge) delivery, SUM(s.tax) tax, SUM(s.total-s.tax) revenue, SUM(${COGS}) cogs, SUM(s.total-s.tax-${COGS}) profit
    FROM sales s WHERE s.status='delivered'${d.sql} GROUP BY period ORDER BY period`, ...d.p)
  return { title, cols: [{ key: 'period', label: labelName }, { key: 'orders', label: 'Sales' }, { key: 'gross', label: 'Gross total' }, { key: 'discount', label: 'Discount' }, { key: 'delivery', label: 'Delivery' }, { key: 'tax', label: 'Tax' }, { key: 'revenue', label: 'Revenue' }, { key: 'cogs', label: 'COGS' }, { key: 'profit', label: 'Profit' }], rows, totals: sum(rows, ['orders', 'gross', 'discount', 'delivery', 'tax', 'revenue', 'cogs', 'profit']), note: NOTE }
}
function itemReport(title: string, groupExpr: string, nameCols: Col[], from?: string, to?: string, order = 'revenue DESC', limit = 500, joins = ''): Report {
  const d = rng('s.date', from, to)
  const rows = all<any>(`SELECT ${groupExpr} FROM sale_items si JOIN sales s ON s.id=si.sale_id JOIN variants v ON v.id=si.variant_id JOIN products p ON p.id=v.product_id ${joins}
    WHERE s.status='delivered'${d.sql} GROUP BY ${nameCols.map(c => c.key === 'category' ? 'COALESCE(c.name,\'Uncategorised\')' : c.key === 'size' ? 'si.size' : 'p.id').join(',')} ORDER BY ${order} LIMIT ${limit}`, ...d.p)
  const cols = [...nameCols, { key: 'qty', label: 'Qty sold' }, { key: 'revenue', label: 'Sales amount' }, { key: 'cost', label: 'Cost' }, { key: 'profit', label: 'Profit' }]
  return { title, cols, rows, totals: sum(rows, ['qty', 'revenue', 'cost', 'profit']), note: NOTE + ' Amounts are item price × qty (before order-level discount).' }
}
const ITEM_AGG = 'SUM(si.qty) qty, SUM(si.qty*si.price) revenue, SUM(si.qty*si.cost) cost, SUM(si.qty*(si.price-si.cost)) profit'

const REPORTS: Record<string, (from?: string, to?: string) => Report> = {
  'daily-sales': (f, t) => period('Daily Sales Report', 's.date', 'Date', f, t),
  'weekly-sales': (f, t) => period('Weekly Sales Report (week starting Monday)', "date(s.date,'weekday 0','-6 days')", 'Week starting', f, t),
  'monthly-sales': (f, t) => period('Monthly Sales Report', "substr(s.date,1,7)", 'Month', f, t),
  'yearly-sales': (f, t) => period('Yearly Sales Report', "substr(s.date,1,4)", 'Year', f, t),
  'product-wise-sales': (f, t) => itemReport('Product-wise Sales', `p.name name, p.sku sku, ${ITEM_AGG}`, [{ key: 'name', label: 'Product' }, { key: 'sku', label: 'SKU' }], f, t),
  'size-wise-sales': (f, t) => itemReport('Size-wise Sales', `COALESCE(NULLIF(si.size,''),'-') size, ${ITEM_AGG}`, [{ key: 'size', label: 'Size' }], f, t, 'qty DESC'),
  'category-wise-sales': (f, t) => itemReport('Category-wise Sales', `COALESCE(c.name,'Uncategorised') category, ${ITEM_AGG}`, [{ key: 'category', label: 'Category' }], f, t, 'revenue DESC', 500, 'LEFT JOIN categories c ON c.id=p.category_id'),
  'best-selling': (f, t) => { const r = itemReport('Best-Selling Products (top 20)', `p.name name, p.sku sku, ${ITEM_AGG}`, [{ key: 'name', label: 'Product' }, { key: 'sku', label: 'SKU' }], f, t, 'qty DESC', 20); return r },
  'slow-moving': (f, t) => {
    const d = rng('s.date', f, t)
    const rows = all<any>(`SELECT p.name, p.sku, SUM(v.stock) stock, SUM(v.stock*p.purchase_price) stock_value,
        COALESCE((SELECT SUM(si.qty) FROM sale_items si JOIN sales s ON s.id=si.sale_id JOIN variants v2 ON v2.id=si.variant_id WHERE v2.product_id=p.id AND s.status='delivered'${d.sql}),0) sold,
        (SELECT MAX(s.date) FROM sale_items si JOIN sales s ON s.id=si.sale_id JOIN variants v2 ON v2.id=si.variant_id WHERE v2.product_id=p.id AND s.status='delivered') last_sale
      FROM products p JOIN variants v ON v.product_id=p.id WHERE p.archived=0 AND v.archived=0 GROUP BY p.id HAVING stock>0 ORDER BY sold ASC, last_sale ASC LIMIT 100`, ...d.p)
    rows.forEach(r => { r.days_since_last_sale = r.last_sale ? Math.floor((Date.now() - new Date(r.last_sale).getTime()) / 864e5) : 'never sold'; r.last_sale = r.last_sale || '' })
    return { title: 'Slow-Moving Products', cols: [{ key: 'name', label: 'Product' }, { key: 'sku', label: 'SKU' }, { key: 'stock', label: 'In stock' }, { key: 'stock_value', label: 'Stock value' }, { key: 'sold', label: 'Sold in range' }, { key: 'last_sale', label: 'Last sale' }, { key: 'days_since_last_sale', label: 'Days since last sale' }], rows, totals: sum(rows, ['stock', 'stock_value', 'sold']), note: 'Products with stock on hand, least sold in the selected range first.' }
  },
  inventory: () => {
    const rows = all<any>(`SELECT p.name, p.sku, v.color, v.size, v.stock, v.reserved, v.stock-v.reserved available, p.purchase_price cost, v.stock*p.purchase_price value FROM variants v JOIN products p ON p.id=v.product_id WHERE v.archived=0 AND p.archived=0 ORDER BY p.name, v.color, CAST(v.size AS INTEGER)`)
    return { title: 'Inventory Report', cols: [{ key: 'name', label: 'Product' }, { key: 'sku', label: 'SKU' }, { key: 'color', label: 'Color' }, { key: 'size', label: 'Size' }, { key: 'stock', label: 'Stock' }, { key: 'reserved', label: 'Reserved' }, { key: 'available', label: 'Available' }, { key: 'cost', label: 'Unit cost' }, { key: 'value', label: 'Stock value' }], rows, totals: sum(rows, ['stock', 'reserved', 'available', 'value']), note: 'Current stock (date range is not applicable).' }
  },
  purchase: (f, t) => {
    const d = rng('p.date', f, t)
    const rows = all<any>(`SELECT p.date, p.invoice_no, COALESCE(s.name,'') supplier, p.subtotal, p.shipping, p.additional, p.total, p.return_amount, p.paid, p.due FROM v_purchases p LEFT JOIN suppliers s ON s.id=p.supplier_id WHERE 1=1${d.sql} ORDER BY p.date DESC, p.id DESC`, ...d.p)
    return { title: 'Purchase Report', cols: [{ key: 'date', label: 'Date' }, { key: 'invoice_no', label: 'Invoice' }, { key: 'supplier', label: 'Supplier' }, { key: 'subtotal', label: 'Items' }, { key: 'shipping', label: 'Shipping' }, { key: 'additional', label: 'Additional' }, { key: 'total', label: 'Total' }, { key: 'return_amount', label: 'Returned' }, { key: 'paid', label: 'Paid' }, { key: 'due', label: 'Due' }], rows, totals: sum(rows, ['subtotal', 'shipping', 'additional', 'total', 'return_amount', 'paid', 'due']) }
  },
  supplier: (f, t) => {
    const d = rng('p.date', f, t); const d2 = rng('sp.date', f, t)
    const rows = all<any>(`SELECT s.name, s.phone,
        COALESCE((SELECT SUM(p.total) FROM purchases p WHERE p.supplier_id=s.id${d.sql}),0) purchases,
        COALESCE((SELECT SUM(sp.amount) FROM supplier_payments sp WHERE sp.supplier_id=s.id${d2.sql}),0) payments,
        (SELECT due FROM v_supplier_due WHERE supplier_id=s.id) due FROM suppliers s ORDER BY due DESC`, ...d.p, ...d2.p)
    return { title: 'Supplier Report', cols: [{ key: 'name', label: 'Supplier' }, { key: 'phone', label: 'Phone' }, { key: 'purchases', label: 'Purchases (range)' }, { key: 'payments', label: 'Payments (range)' }, { key: 'due', label: 'Total due (all time)' }], rows, totals: sum(rows, ['purchases', 'payments', 'due']) }
  },
  customer: (f, t) => {
    const d = rng('s.date', f, t)
    const rows = all<any>(`SELECT c.name, c.phone, c.type, COUNT(s.id) orders, COALESCE(SUM(s.total),0) spent, (SELECT due FROM v_customer_due WHERE customer_id=c.id) due, MAX(s.date) last_order
      FROM customers c LEFT JOIN sales s ON s.customer_id=c.id AND s.status='delivered'${d.sql} GROUP BY c.id ORDER BY spent DESC`, ...d.p)
    return { title: 'Customer Report', cols: [{ key: 'name', label: 'Customer' }, { key: 'phone', label: 'Phone' }, { key: 'type', label: 'Type' }, { key: 'orders', label: 'Orders (range)' }, { key: 'spent', label: 'Spent (range)' }, { key: 'due', label: 'Due (all time)' }, { key: 'last_order', label: 'Last order' }], rows, totals: sum(rows, ['orders', 'spent', 'due']), note: NOTE }
  },
  expense: (f, t) => {
    const d = rng('e.date', f, t)
    const cats = all<any>(`SELECT category, COUNT(*) count, SUM(amount) total FROM expenses e WHERE 1=1${d.sql} GROUP BY category ORDER BY total DESC`, ...d.p)
    const list = all<any>(`SELECT e.date, e.category, e.amount, e.method, COALESCE(e.note,'') note FROM expenses e WHERE 1=1${d.sql} ORDER BY e.date DESC, e.id DESC`, ...d.p)
    return { title: 'Expense Report', cols: [{ key: 'category', label: 'Category' }, { key: 'count', label: 'Entries' }, { key: 'total', label: 'Total' }], rows: cats, totals: sum(cats, ['count', 'total']), sections: [{ title: 'All expenses', cols: [{ key: 'date', label: 'Date' }, { key: 'category', label: 'Category' }, { key: 'amount', label: 'Amount' }, { key: 'method', label: 'Method' }, { key: 'note', label: 'Note' }], rows: list }] }
  },
  'profit-loss': (f, t) => {
    const p = pnl(f, t)
    const rows: any[] = [
      { item: 'Sales (net of tax)', amount: p.sales_net }, { item: 'Less: returns / exchange adjustments', amount: p.returns_adjustment }, { item: 'Revenue', amount: p.revenue },
      { item: 'Cost of goods sold', amount: -p.cogs }, { item: 'Gross profit', amount: p.gross_profit },
      ...p.expense_categories.map((c: any) => ({ item: 'Expense: ' + c.category, amount: -c.total })),
      { item: 'Stock losses (damaged / lost)', amount: -p.stock_losses }, { item: 'Net profit', amount: p.net_profit }, { item: 'Net margin %', amount: Number(p.margin.toFixed(2)) }]
    return { title: 'Profit & Loss Report', cols: [{ key: 'item', label: 'Item' }, { key: 'amount', label: 'Amount' }], rows }
  },
  payment: (f, t) => {
    const methods = paymentMethods(); const d = rng('date', f, t)
    const rows = methods.map(m => {
      const one = (table: string, expr: string, where: string) => Number(all<any>(`SELECT COALESCE(SUM(${expr}),0) v FROM ${table} WHERE ${where}${d.sql}`, ...(where.includes('?') ? [m] : []), ...d.p)[0].v)
      const received = one('payments', 'amount', 'method=? AND amount>0'); const refunds = one('payments', '-amount', 'method=? AND amount<0')
      const supplier = one('supplier_payments', 'amount', 'method=?'); const expenses = one('expenses', 'amount', 'method=?')
      return { method: m, received, refunds, supplier, expenses, net: received - refunds - supplier - expenses }
    })
    return { title: 'Payment Report', cols: [{ key: 'method', label: 'Method' }, { key: 'received', label: 'Received from customers' }, { key: 'refunds', label: 'Refunds' }, { key: 'supplier', label: 'Paid to suppliers' }, { key: 'expenses', label: 'Expenses paid' }, { key: 'net', label: 'Net movement' }], rows, totals: sum(rows, ['received', 'refunds', 'supplier', 'expenses', 'net']) }
  },
  return: (f, t) => {
    const d = rng('r.date', f, t)
    const rows = all<any>(`SELECT r.date, s.invoice_no, r.kind, COALESCE(r.reason,'') reason, r.adjustment, r.refund_amount, COALESCE(r.refund_method,'') refund_method,
        (SELECT group_concat(p.name || ' ' || v.color || ' ' || v.size || ' x' || ri.qty || (CASE ri.direction WHEN 'in' THEN ' (in)' ELSE ' (out)' END), '; ') FROM return_items ri JOIN variants v ON v.id=ri.variant_id JOIN products p ON p.id=v.product_id WHERE ri.return_id=r.id) items
      FROM returns r LEFT JOIN sales s ON s.id=r.sale_id WHERE 1=1${d.sql} ORDER BY r.date DESC, r.id DESC`, ...d.p)
    return { title: 'Return & Exchange Report', cols: [{ key: 'date', label: 'Date' }, { key: 'invoice_no', label: 'Invoice' }, { key: 'kind', label: 'Type' }, { key: 'reason', label: 'Reason' }, { key: 'items', label: 'Items' }, { key: 'adjustment', label: 'Revenue adj.' }, { key: 'refund_amount', label: 'Refund' }, { key: 'refund_method', label: 'Refund via' }], rows, totals: sum(rows, ['adjustment', 'refund_amount']) }
  }
}

export default defineApi('/api/reports', r => {
  r.get('/index/list', () => Object.keys(REPORTS))
  r.get('/:name', (e) => {
    const fn = REPORTS[getRouterParam(e, 'name') || '']; if (!fn) throw bad('Unknown report', 404)
    const q = qs(e); return fn(q.from || undefined, q.to || undefined)
  })
})
