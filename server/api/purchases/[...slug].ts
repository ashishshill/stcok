import { defineApi, body, bad, notFound, qs, like, num, str, uid, dateRange } from '../../utils/api'
import { all, get, run, tx, today } from '../../utils/db'
import { moveStock } from '../../utils/stock'
import { nextNumber, paymentMethods } from '../../utils/settings'

const r2 = (n: number) => Math.round(n * 100) / 100

function detail(id: number) {
  const p = get<any>(`SELECT p.*, s.name supplier_name, s.phone supplier_phone, s.address supplier_address FROM v_purchases p LEFT JOIN suppliers s ON s.id=p.supplier_id WHERE p.id=?`, id)
  if (!p) return null
  const items = all<any>(`SELECT pi.*, pr.name, v.color, v.size, COALESCE(NULLIF(v.sku,''),pr.sku) sku,
      COALESCE((SELECT SUM(ri.qty) FROM purchase_return_items ri JOIN purchase_returns r ON r.id=ri.return_id WHERE r.purchase_id=pi.purchase_id AND ri.variant_id=pi.variant_id),0) returned_total
      FROM purchase_items pi JOIN variants v ON v.id=pi.variant_id JOIN products pr ON pr.id=v.product_id WHERE pi.purchase_id=? ORDER BY pi.id`, id)
  // returned_total is per variant across the purchase; compute returnable per variant (repeated variant lines share it)
  const bought: Record<number, number> = {}
  for (const i of items) bought[i.variant_id] = (bought[i.variant_id] || 0) + i.qty
  for (const i of items) { i.returned = i.returned_total; i.returnable = bought[i.variant_id] - i.returned_total }
  const payments = all('SELECT * FROM supplier_payments WHERE purchase_id=? ORDER BY date, id', id)
  const returns = all<any>('SELECT * FROM purchase_returns WHERE purchase_id=? ORDER BY id', id)
  for (const x of returns) x.items = all(`SELECT ri.*, pr.name, v.color, v.size FROM purchase_return_items ri JOIN variants v ON v.id=ri.variant_id JOIN products pr ON pr.id=v.product_id WHERE ri.return_id=?`, x.id)
  return { purchase: p, items, payments, returns, methods: paymentMethods() }
}

export default defineApi('/api/purchases', r => {
  r.get('/', (e) => {
    const q = qs(e); const where = ['1=1']; const p: any[] = []
    if (q.supplier_id) { where.push('p.supplier_id=?'); p.push(q.supplier_id) }
    if (q.due === '1') where.push('p.due > 0.005')
    if (q.q) { where.push('(p.invoice_no LIKE ? OR s.name LIKE ?)'); p.push(like(q.q), like(q.q)) }
    const d = dateRange(q, 'p.date'); where.push(...d.w); p.push(...d.p)
    const rows = all<any>(`SELECT p.*, s.name supplier_name, (SELECT COALESCE(SUM(qty),0) FROM purchase_items WHERE purchase_id=p.id) qty
      FROM v_purchases p LEFT JOIN suppliers s ON s.id=p.supplier_id WHERE ${where.join(' AND ')} ORDER BY p.date DESC, p.id DESC LIMIT ${Math.min(num(q.limit, 500), 5000)}`, ...p)
    const totals = rows.reduce((a, x) => ({ total: a.total + x.total, paid: a.paid + x.paid, due: a.due + x.due, returns: a.returns + x.return_amount }), { total: 0, paid: 0, due: 0, returns: 0 })
    return { rows, totals }
  })

  r.get('/report', (e) => {
    const q = qs(e); const d = dateRange(q, 'p.date'); const w = ['1=1', ...d.w].join(' AND ')
    const bySupplier = all(`SELECT COALESCE(s.name,'(none)') supplier, COUNT(*) purchases, SUM(p.total) total, SUM(p.paid) paid, SUM(p.due) due, SUM(p.return_amount) returns
      FROM v_purchases p LEFT JOIN suppliers s ON s.id=p.supplier_id WHERE ${w} GROUP BY p.supplier_id ORDER BY total DESC`, ...d.p)
    const byProduct = all(`SELECT pr.name, SUM(pi.qty) qty, SUM(pi.qty*pi.price) amount, SUM(pi.qty*COALESCE(pi.landed_cost,pi.price)) landed_amount
      FROM purchase_items pi JOIN purchases p ON p.id=pi.purchase_id JOIN variants v ON v.id=pi.variant_id JOIN products pr ON pr.id=v.product_id WHERE ${w} GROUP BY pr.id ORDER BY amount DESC`, ...d.p)
    const t = get<any>(`SELECT COUNT(*) purchases, COALESCE(SUM(total),0) total, COALESCE(SUM(shipping),0) shipping, COALESCE(SUM(additional),0) additional, COALESCE(SUM(paid),0) paid, COALESCE(SUM(due),0) due, COALESCE(SUM(return_amount),0) returns FROM v_purchases p WHERE ${w}`, ...d.p)
    return { totals: t, bySupplier, byProduct }
  })

  r.get('/variants-by-ids', (e) => {
    const ids = String(qs(e).ids || '').split(',').map(Number).filter(Boolean); if (!ids.length) return []
    return all(`SELECT v.id variant_id, v.product_id, p.name, COALESCE(NULLIF(v.sku,''),p.sku) sku, v.color, v.size, v.stock, v.reserved, v.stock-v.reserved available, p.purchase_price, p.selling_price, COALESCE(p.discount_price,p.selling_price) price
      FROM variants v JOIN products p ON p.id=v.product_id WHERE v.id IN (${ids.map(() => '?').join(',')})`, ...ids)
  })

  r.get('/:id', (e) => { const d = detail(num(getRouterParam(e, 'id'))); if (!d) throw notFound('Purchase'); return d })

  r.post('/', async (e) => {
    const userId = uid(e); const b = await body(e)
    const items: any[] = (b.items || []).map((i: any) => ({ variant_id: num(i.variant_id), qty: Math.floor(num(i.qty)), price: num(i.price) }))
    if (!items.length) throw bad('Add at least one product')
    if (items.some(i => !i.variant_id || i.qty <= 0 || i.price < 0)) throw bad('Each line needs a quantity greater than zero and a valid price')
    if (!b.supplier_id || !get('SELECT id FROM suppliers WHERE id=?', num(b.supplier_id))) throw bad('Please select a supplier')
    const shipping = num(b.shipping), additional = num(b.additional)
    if (shipping < 0 || additional < 0) throw bad('Costs cannot be negative')
    const subtotal = r2(items.reduce((a, i) => a + i.qty * i.price, 0)); const total = r2(subtotal + shipping + additional)
    const paid = r2(num(b.paid)); if (paid < 0) throw bad('Paid amount cannot be negative'); if (paid > total + 0.005) throw bad('Paid amount is more than the total')
    const date = b.date || today(); const extra = shipping + additional
    const totalQty = items.reduce((a, i) => a + i.qty, 0)
    return tx(() => {
      const no = nextNumber('purchase')
      const pid = run('INSERT INTO purchases(invoice_no,supplier_id,date,shipping,additional,subtotal,total,note,created_by) VALUES (?,?,?,?,?,?,?,?,?)', no, num(b.supplier_id), date, shipping, additional, subtotal, total, str(b.note), userId).id
      for (const it of items) {
        const lineVal = it.qty * it.price
        const extraShare = subtotal > 0 ? extra * (lineVal / subtotal) : extra * (it.qty / totalQty)
        const landed = r2(it.price + extraShare / it.qty)
        const v = get<any>('SELECT v.product_id FROM variants v WHERE v.id=?', it.variant_id); if (!v) throw bad('Variant not found')
        const pr = get<any>('SELECT purchase_price, (SELECT COALESCE(SUM(stock),0) FROM variants WHERE product_id=p.id) stock FROM products p WHERE id=?', v.product_id)
        const oldQty = Math.max(0, pr.stock)
        const avg = oldQty <= 0 ? landed : r2((oldQty * pr.purchase_price + it.qty * landed) / (oldQty + it.qty))
        run('INSERT INTO purchase_items(purchase_id,variant_id,qty,price,landed_cost) VALUES (?,?,?,?,?)', pid, it.variant_id, it.qty, it.price, landed)
        moveStock({ variantId: it.variant_id, type: 'purchase', qty: it.qty, unitCost: landed, refType: 'purchase', refId: pid, note: no, userId, date })
        run('UPDATE products SET purchase_price=?, updated_at=CURRENT_TIMESTAMP WHERE id=?', avg, v.product_id)
      }
      if (paid > 0) run('INSERT INTO supplier_payments(supplier_id,purchase_id,amount,method,date,note) VALUES (?,?,?,?,?,?)', num(b.supplier_id), pid, paid, String(b.method || 'cash'), date, 'Paid at purchase')
      return { id: pid, invoice_no: no }
    })
  })

  r.post('/:id/payments', async (e) => {
    const id = num(getRouterParam(e, 'id')); const b = await body(e)
    const p = get<any>('SELECT supplier_id, due FROM v_purchases WHERE id=?', id); if (!p) throw notFound('Purchase')
    const amount = r2(num(b.amount)); if (amount <= 0) throw bad('Amount must be greater than zero')
    if (amount > p.due + 0.005 && !b.force) throw bad(`Amount is more than the due (${p.due})`)
    run('INSERT INTO supplier_payments(supplier_id,purchase_id,amount,method,date,note) VALUES (?,?,?,?,?,?)', p.supplier_id, id, amount, String(b.method || 'cash'), b.date || today(), str(b.note))
    return { ok: true }
  })

  r.post('/:id/return', async (e) => {
    const userId = uid(e); const id = num(getRouterParam(e, 'id')); const b = await body(e)
    const d = detail(id); if (!d) throw notFound('Purchase')
    const want = (b.items || []).map((i: any) => ({ variant_id: num(i.variant_id), qty: Math.floor(num(i.qty)) })).filter((i: any) => i.qty > 0)
    if (!want.length) throw bad('Enter a quantity to return')
    return tx(() => {
      const date = b.date || today(); let amount = 0
      const rid = run('INSERT INTO purchase_returns(purchase_id,date,amount,note) VALUES (?,?,0,?)', id, date, str(b.note)).id
      for (const w of want) {
        const lines = d.items.filter((i: any) => i.variant_id === w.variant_id); if (!lines.length) throw bad('Item is not part of this purchase')
        if (w.qty > lines[0].returnable) throw bad(`Cannot return ${w.qty}; only ${lines[0].returnable} returnable for ${lines[0].name}`)
        const price = lines[0].price
        run('INSERT INTO purchase_return_items(return_id,variant_id,qty,price) VALUES (?,?,?,?)', rid, w.variant_id, w.qty, price)
        moveStock({ variantId: w.variant_id, type: 'purchase_return', qty: -w.qty, unitCost: price, refType: 'purchase_return', refId: rid, note: d.purchase.invoice_no, userId, date })
        amount += w.qty * price
      }
      run('UPDATE purchase_returns SET amount=? WHERE id=?', r2(amount), rid)
      return { ok: true, amount: r2(amount) }
    })
  })
})
