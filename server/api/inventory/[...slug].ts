import { defineApi, body, bad, qs, like, num, str, uid, dateRange } from '../../utils/api'
import { all, get, tx, today } from '../../utils/db'
import { moveStock, type MoveType } from '../../utils/stock'
import { getSetting } from '../../utils/settings'

const threshold = () => num(getSetting('low_stock_threshold', '5'))
const STOCK_SQL = `SELECT v.id variant_id, v.product_id, p.name, p.sku product_sku, COALESCE(NULLIF(v.sku,''),p.sku) sku, COALESCE(NULLIF(v.barcode,''),p.barcode) barcode, v.color, v.size,
  v.stock, v.reserved, v.stock - v.reserved available, p.purchase_price, p.selling_price, v.stock * p.purchase_price cost_value, v.stock * p.selling_price retail_value,
  c.name category, p.category_id, b.name brand, p.status
  FROM variants v JOIN products p ON p.id=v.product_id LEFT JOIN categories c ON c.id=p.category_id LEFT JOIN brands b ON b.id=p.brand_id`

function stockRows(q: Record<string, string>) {
  const where = ['p.archived=0', 'v.archived=0']; const p: any[] = []
  if (q.q) { where.push('(p.name LIKE ? OR p.sku LIKE ? OR v.sku LIKE ? OR v.barcode LIKE ? OR p.barcode LIKE ? OR v.color LIKE ?)'); p.push(...Array(6).fill(like(q.q))) }
  if (q.category_id) { where.push('p.category_id=?'); p.push(q.category_id) }
  if (q.brand_id) { where.push('p.brand_id=?'); p.push(q.brand_id) }
  if (q.product_id) { where.push('p.id=?'); p.push(q.product_id) }
  if (q.low === '1') { where.push('v.stock - v.reserved <= ?'); p.push(threshold()) }
  return all(`${STOCK_SQL} WHERE ${where.join(' AND ')} ORDER BY p.name, v.color, CAST(v.size AS INTEGER), v.size LIMIT ${Math.min(num(q.limit, 3000), 10000)}`, ...p)
}

export default defineApi('/api/inventory', r => {
  r.get('/stock', (e) => stockRows(qs(e)))
  r.get('/report', (e) => {
    const rows = stockRows(qs(e))
    const t = rows.reduce((a: any, x: any) => ({ stock: a.stock + x.stock, reserved: a.reserved + x.reserved, cost: a.cost + x.cost_value, retail: a.retail + x.retail_value }), { stock: 0, reserved: 0, cost: 0, retail: 0 })
    return { rows, totals: t }
  })
  r.get('/low-stock', () => {
    const t = threshold()
    const items = all(`${STOCK_SQL} WHERE p.archived=0 AND v.archived=0 AND v.stock - v.reserved <= ? ORDER BY (v.stock - v.reserved), p.name`, t)
    return { threshold: t, count: items.length, out_of_stock: items.filter((i: any) => i.available <= 0).length, items }
  })
  r.get('/movements', (e) => {
    const q = qs(e); const where: string[] = ['1=1']; const p: any[] = []
    if (q.variant_id) { where.push('m.variant_id=?'); p.push(q.variant_id) }
    if (q.product_id) { where.push('v.product_id=?'); p.push(q.product_id) }
    if (q.type) { where.push('m.type=?'); p.push(q.type) }
    if (q.q) { where.push('(pr.name LIKE ? OR v.sku LIKE ?)'); p.push(like(q.q), like(q.q)) }
    const d = dateRange(q, 'm.date'); where.push(...d.w); p.push(...d.p)
    return all(`SELECT m.id,m.date,m.created_at,m.type,m.qty,m.balance_after,m.unit_cost,m.ref_type,m.ref_id,m.note, pr.name, v.color, v.size, COALESCE(NULLIF(v.sku,''),pr.sku) sku, u.username user
      FROM stock_movements m JOIN variants v ON v.id=m.variant_id JOIN products pr ON pr.id=v.product_id LEFT JOIN users u ON u.id=m.user_id
      WHERE ${where.join(' AND ')} ORDER BY m.id DESC LIMIT ${Math.min(num(q.limit, 500), 5000)}`, ...p)
  })
  r.get('/valuation', () => {
    const cats = all(`SELECT COALESCE(c.name,'Uncategorized') category, COUNT(v.id) variants, COALESCE(SUM(v.stock),0) qty, COALESCE(SUM(v.stock*p.purchase_price),0) cost_value, COALESCE(SUM(v.stock*p.selling_price),0) retail_value
      FROM variants v JOIN products p ON p.id=v.product_id LEFT JOIN categories c ON c.id=p.category_id WHERE p.archived=0 AND v.archived=0 GROUP BY c.id ORDER BY cost_value DESC`)
    const total = cats.reduce((a: any, x: any) => ({ qty: a.qty + x.qty, cost_value: a.cost_value + x.cost_value, retail_value: a.retail_value + x.retail_value }), { qty: 0, cost_value: 0, retail_value: 0 })
    return { categories: cats, total, potential_profit: total.retail_value - total.cost_value }
  })

  // Single adjustment. type: stock_in | stock_out | adjustment | damaged | lost | return
  r.post('/move', async (e) => {
    const userId = uid(e); const b = await body(e)
    const type = String(b.type) as MoveType
    if (!['stock_in', 'stock_out', 'adjustment', 'damaged', 'lost', 'return'].includes(type)) throw bad('Invalid movement type')
    const items: any[] = Array.isArray(b.items) ? b.items : [b]
    return tx(() => {
      const out: any[] = []
      for (const it of items) {
        const vid = num(it.variant_id); const v = get<any>('SELECT stock FROM variants WHERE id=?', vid)
        if (!v) throw bad('Variant not found')
        let qty = Math.floor(num(it.qty))
        if (type === 'adjustment') { qty = (it.mode || b.mode) === 'set' ? qty - v.stock : qty; if (qty === 0) continue }
        else {
          if (qty <= 0) throw bad('Quantity must be greater than zero')
          if (['stock_out', 'damaged', 'lost'].includes(type)) qty = -qty
        }
        const note = str(it.note ?? b.note)
        if (['adjustment', 'damaged', 'lost'].includes(type) && !note) throw bad('Please enter a reason / note')
        out.push({ variant_id: vid, balance: moveStock({ variantId: vid, type, qty, unitCost: it.unit_cost === '' || it.unit_cost == null ? null : num(it.unit_cost), note: note ?? undefined, userId, date: b.date || today() }) })
      }
      return { ok: true, results: out }
    })
  })

  // Physical verification: items [{variant_id, counted}] -> 'verification' movements for differences
  r.post('/verify', async (e) => {
    const userId = uid(e); const { items, note } = await body(e)
    if (!Array.isArray(items) || !items.length) throw bad('Nothing to apply')
    return tx(() => {
      let changed = 0, plus = 0, minus = 0
      for (const it of items) {
        if (it.counted === '' || it.counted == null) continue
        const v = get<any>('SELECT stock FROM variants WHERE id=?', num(it.variant_id)); if (!v) continue
        const diff = Math.floor(num(it.counted)) - v.stock
        if (!diff) continue
        moveStock({ variantId: num(it.variant_id), type: 'verification', qty: diff, note: str(note) || 'Physical stock verification', userId })
        changed++; diff > 0 ? plus += diff : minus += -diff
      }
      return { ok: true, changed, plus, minus }
    })
  })
})
