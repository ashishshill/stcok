import { defineApi } from '../../utils/api'
import { all, get, localDate } from '../../utils/db'
import { summary, receivables, stockValue, lowStockThreshold } from '../../utils/finance'

const ymd = (d: Date) => localDate(d)
export default defineApi('/api/dashboard', r => {
  r.get('/summary', () => {
    const now = new Date(); const today = ymd(now)
    const monthStart = today.slice(0, 8) + '01'
    const all_ = summary()
    const todaySales = get<any>("SELECT COALESCE(SUM(total),0) v, COUNT(*) n FROM sales WHERE status='delivered' AND date=?", today)
    const monthSales = get<any>("SELECT COALESCE(SUM(total),0) v, COUNT(*) n FROM sales WHERE status='delivered' AND date>=?", monthStart)
    const thr = lowStockThreshold()
    const low = all<any>(`SELECT v.id variant_id, p.name, v.color, v.size, v.stock, v.reserved, v.stock-v.reserved available FROM variants v JOIN products p ON p.id=v.product_id
      WHERE v.archived=0 AND p.archived=0 AND v.stock-v.reserved<=? ORDER BY available, p.name LIMIT 8`, thr)
    const lowCount = get<any>('SELECT COUNT(*) c FROM variants v JOIN products p ON p.id=v.product_id WHERE v.archived=0 AND p.archived=0 AND v.stock-v.reserved<=?', thr).c
    const pending = get<any>("SELECT COUNT(*) c FROM sales WHERE kind='order' AND status NOT IN ('delivered','cancelled','returned')").c
    // daily last 30 days
    const d30 = ymd(new Date(now.getTime() - 29 * 864e5))
    const dm = new Map(all<any>("SELECT date d, SUM(total) v FROM sales WHERE status='delivered' AND date>=? GROUP BY date", d30).map(x => [x.d, x.v]))
    const daily = Array.from({ length: 30 }, (_, i) => { const d = ymd(new Date(now.getTime() - (29 - i) * 864e5)); return { label: d.slice(5), value: dm.get(d) || 0 } })
    // monthly last 12
    const first = new Date(now.getFullYear(), now.getMonth() - 11, 1)
    const mm = new Map(all<any>("SELECT substr(date,1,7) m, SUM(total) v FROM sales WHERE status='delivered' AND date>=? GROUP BY m", ymd(first)).map(x => [x.m, x.v]))
    const monthly = Array.from({ length: 12 }, (_, i) => { const d = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1); const k = ymd(d).slice(0, 7); return { label: k, value: mm.get(k) || 0 } })
    return {
      total_sales: all_.total_sales, total_sales_count: all_.sales_count, today_sales: todaySales.v, today_count: todaySales.n, month_sales: monthSales.v, month_count: monthSales.n,
      revenue: all_.revenue, profit: all_.net_profit, gross_profit: all_.gross_profit, expenses: all_.expenses,
      stock_value: stockValue(), products: get<any>('SELECT COUNT(*) c FROM products WHERE archived=0').c,
      low_stock_count: lowCount, low_stock: low, pending_orders: pending, pending_payments: receivables(),
      recent_sales: all("SELECT id, invoice_no, kind, date, COALESCE((SELECT name FROM customers WHERE id=customer_id), customer_name, 'Walk-in') customer, total, status FROM sales ORDER BY id DESC LIMIT 6"),
      recent_purchases: all("SELECT p.id, p.invoice_no, p.date, COALESCE(s.name,'') supplier, p.total FROM purchases p LEFT JOIN suppliers s ON s.id=p.supplier_id ORDER BY p.id DESC LIMIT 6"),
      best_selling: all(`SELECT p.id product_id, p.name, SUM(si.qty) qty, SUM(si.qty*si.price) revenue FROM sale_items si JOIN sales s ON s.id=si.sale_id JOIN variants v ON v.id=si.variant_id JOIN products p ON p.id=v.product_id
        WHERE s.status='delivered' GROUP BY p.id ORDER BY qty DESC LIMIT 5`),
      daily, monthly,
      by_channel: all("SELECT channel, COUNT(*) n, SUM(total) total FROM sales WHERE status='delivered' AND date>=? GROUP BY channel ORDER BY total DESC", monthStart),
      by_method: all('SELECT method, SUM(amount) total FROM payments WHERE date>=? GROUP BY method ORDER BY total DESC', monthStart)
    }
  })
})
