import { defineApi, qs, body, uid, like, num } from '../../utils/api'
import { all } from '../../utils/db'
import { createSale, commonRoutes, LIST_COLS } from '../../utils/saleflow'
import { applyCoupon } from '../../utils/coupons'

export default defineApi('/api/sales', r => {
  r.get('/', (e) => {
    const q = qs(e); const w: string[] = ['1=1']; const p: any[] = []
    if (q.kind) { w.push('s.kind=?'); p.push(q.kind) }
    if (q.status) { w.push('s.status=?'); p.push(q.status) }
    if (q.from) { w.push('s.date>=?'); p.push(q.from) }
    if (q.to) { w.push('s.date<=?'); p.push(q.to) }
    if (q.q) { w.push('(s.invoice_no LIKE ? OR s.customer_name LIKE ? OR s.customer_phone LIKE ?)'); p.push(like(q.q), like(q.q), like(q.q)) }
    if (q.pay === 'unpaid') w.push("s.paid<=0 AND s.status NOT IN ('cancelled','returned')")
    if (q.pay === 'partial') w.push('s.paid>0 AND s.due>0.01')
    if (q.pay === 'paid') w.push("s.due<=0.01 AND s.status NOT IN ('cancelled','returned')")
    if (q.method) { w.push('EXISTS(SELECT 1 FROM payments pp WHERE pp.sale_id=s.id AND pp.method=? AND pp.amount>0)'); p.push(q.method) }
    return all(`SELECT ${LIST_COLS} FROM v_sales s WHERE ${w.join(' AND ')} ORDER BY s.date DESC, s.id DESC LIMIT ${Math.min(num(q.limit, 500), 2000)}`, ...p)
  })
  r.post('/coupon-check', async (e) => { const b = await body(e); const c = applyCoupon(b.code, num(b.subtotal)); return { discount: c.discount, code: c.coupon.code } })
  r.post('/', async (e) => createSale(await body(e), 'pos', uid(e)))
  commonRoutes(r)
})
