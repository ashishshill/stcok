import { defineApi, qs, body, uid, like, num, bad, str } from '../../utils/api'
import { all, get, tx } from '../../utils/db'
import { createSale, commonRoutes, editOrder, transition, cancelSale, STATUSES, LIST_COLS } from '../../utils/saleflow'

export default defineApi('/api/orders', r => {
  r.get('/', (e) => {
    const q = qs(e); const w: string[] = ["s.kind='order'"]; const p: any[] = []
    if (q.status) { w.push('s.status=?'); p.push(q.status) }
    if (q.channel) { w.push('s.channel=?'); p.push(q.channel) }
    if (q.preorder) w.push('s.is_preorder=1')
    if (q.from) { w.push('s.date>=?'); p.push(q.from) }
    if (q.to) { w.push('s.date<=?'); p.push(q.to) }
    if (q.q) { w.push('(s.invoice_no LIKE ? OR s.customer_name LIKE ? OR s.customer_phone LIKE ? OR s.tracking_no LIKE ?)'); p.push(like(q.q), like(q.q), like(q.q), like(q.q)) }
    return all(`SELECT ${LIST_COLS} FROM v_sales s WHERE ${w.join(' AND ')} ORDER BY s.date DESC, s.id DESC LIMIT 1000`, ...p)
  })
  r.get('/counts', () => all("SELECT status, COUNT(*) n FROM sales WHERE kind='order' GROUP BY status"))
  r.post('/', async (e) => createSale(await body(e), 'order', uid(e)))
  r.put('/:id', async (e) => editOrder(num(getRouterParam(e, 'id')), await body(e), uid(e)))
  r.post('/:id/status', async (e) => {
    const id = num(getRouterParam(e, 'id')); const b = await body(e); const status = String(b.status)
    if (!STATUSES.includes(status)) throw bad('Unknown status')
    const s = get<any>("SELECT status FROM sales WHERE id=? AND kind='order'", id); if (!s) throw bad('Order not found', 404)
    if (['cancelled', 'returned'].includes(s.status)) throw bad(`Order is ${s.status}; it cannot change any more`)
    if (s.status === 'delivered' && status !== 'returned') throw bad('A delivered order can only be marked Returned')
    if (status === 'returned' && !['shipped', 'delivered'].includes(s.status)) throw bad('Only shipped/delivered orders can be returned')
    if (['cancelled', 'returned'].includes(status)) return cancelSale(id, { status, refund: b.refund !== false, refund_method: str(b.refund_method) }, uid(e))
    return tx(() => { transition(id, status, uid(e), str(b.note)); return { ok: true } })
  })
  commonRoutes(r)
})
