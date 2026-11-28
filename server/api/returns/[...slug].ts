import { defineApi, qs, body, like, num, uid, notFound } from '../../utils/api'
import { all, get } from '../../utils/db'
import { createReturn } from '../../utils/saleflow'

const ITEMS = `SELECT ri.*, p.name, v.color, v.size FROM return_items ri JOIN variants v ON v.id=ri.variant_id JOIN products p ON p.id=v.product_id WHERE ri.return_id=?`
export default defineApi('/api/returns', r => {
  r.get('/', (e) => {
    const q = qs(e); const w = ['1=1']; const p: any[] = []
    if (q.kind === 'exchange') w.push("r.kind<>'return'"); else if (q.kind) { w.push('r.kind=?'); p.push(q.kind) }
    if (q.from) { w.push('r.date>=?'); p.push(q.from) }
    if (q.to) { w.push('r.date<=?'); p.push(q.to) }
    if (q.q) { w.push('(s.invoice_no LIKE ? OR s.customer_name LIKE ? OR r.reason LIKE ?)'); p.push(like(q.q), like(q.q), like(q.q)) }
    const rows = all<any>(`SELECT r.*, s.invoice_no, s.customer_name, s.customer_phone,
      (SELECT COALESCE(SUM(qty),0) FROM return_items WHERE return_id=r.id AND direction='in') qty_in,
      (SELECT COALESCE(SUM(qty),0) FROM return_items WHERE return_id=r.id AND direction='out') qty_out,
      (SELECT COUNT(*) FROM return_items WHERE return_id=r.id AND condition='damaged' AND direction='in') damaged_lines
      FROM returns r JOIN sales s ON s.id=r.sale_id WHERE ${w.join(' AND ')} ORDER BY r.date DESC, r.id DESC LIMIT 1000`, ...p)
    return rows
  })
  r.get('/sale-search', (e) => {
    const q = qs(e).q || ''
    return all(`SELECT id,invoice_no,date,customer_name,customer_phone,total,status FROM sales WHERE status IN ('shipped','delivered') AND (invoice_no LIKE ? OR customer_name LIKE ? OR customer_phone LIKE ?) ORDER BY id DESC LIMIT 20`, like(q), like(q), like(q))
  })
  // items of a sale with how many can still be returned (aggregated per variant)
  r.get('/sale/:id', (e) => {
    const id = num(getRouterParam(e, 'id'))
    const sale = get<any>('SELECT * FROM v_sales WHERE id=?', id); if (!sale) throw notFound('Sale')
    const items = all(`SELECT si.variant_id, si.name, si.color, si.size, SUM(si.qty) sold, ROUND(SUM(si.qty*si.price)/SUM(si.qty),2) price,
      COALESCE((SELECT SUM(ri.qty) FROM return_items ri JOIN returns r ON r.id=ri.return_id WHERE r.sale_id=si.sale_id AND ri.variant_id=si.variant_id AND ri.direction='in'),0) returned
      FROM sale_items si WHERE si.sale_id=? GROUP BY si.variant_id`, id)
    return { sale, items }
  })
  r.get('/:id', (e) => {
    const id = num(getRouterParam(e, 'id'))
    const ret = get<any>('SELECT r.*, s.invoice_no, s.customer_name, s.customer_phone FROM returns r JOIN sales s ON s.id=r.sale_id WHERE r.id=?', id); if (!ret) throw notFound('Return')
    return { ...ret, items: all(ITEMS, id) }
  })
  r.post('/', async (e) => createReturn(await body(e), uid(e)))
})
