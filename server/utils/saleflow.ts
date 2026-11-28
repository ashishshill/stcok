import type { Router } from 'h3'
import { all, get, run, tx, localDate } from './db'
import { moveStock, reserveStock, availableStock } from './stock'
import { bad, notFound, num, str, body, uid } from './api'
import { getSetting, nextNumber, paymentMethods } from './settings'
import { applyCoupon } from './coupons'

export const STATUSES = ['pending', 'confirmed', 'processing', 'ready', 'shipped', 'delivered', 'cancelled', 'returned']
export type Group = 'RESERVED' | 'OUT' | 'NONE'
export const groupOf = (s: string): Group => (['pending', 'confirmed', 'processing', 'ready'].includes(s) ? 'RESERVED' : ['shipped', 'delivered'].includes(s) ? 'OUT' : 'NONE')
export const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100

export function initFlow() { /* order_events now lives in the main schema */ }
export function addEvent(saleId: number, status: string, note: string | null, userId?: number) {
  initFlow(); run('INSERT INTO order_events(sale_id,status,note,user_id) VALUES (?,?,?,?)', saleId, status, note, userId ?? null)
}

// ---------- stock transitions (single source of truth) ----------
function leaveGroup(sale: any, items: any[], g: Group) {
  for (const it of items) {
    if (g === 'RESERVED') reserveStock(it.variant_id, -it.qty)
    else if (g === 'OUT') moveStock({ variantId: it.variant_id, type: 'sale_reverse', qty: it.qty, unitCost: it.cost, refType: 'sale', refId: sale.id, note: `${sale.invoice_no} reversed`, date: localDate(), allowNegative: true })
  }
}
function enterGroup(sale: any, items: any[], g: Group) {
  if (g === 'NONE') return
  for (const it of items) {
    const pc = get<any>('SELECT p.purchase_price FROM variants v JOIN products p ON p.id=v.product_id WHERE v.id=?', it.variant_id)
    const cost = pc?.purchase_price ?? 0
    run('UPDATE sale_items SET cost=? WHERE id=?', cost, it.id); it.cost = cost
    if (!sale.is_preorder && availableStock(it.variant_id) < it.qty) throw bad(`Not enough stock for "${it.name}" ${it.color || ''} ${it.size || ''} (available ${availableStock(it.variant_id)}, need ${it.qty})`)
    if (g === 'RESERVED') reserveStock(it.variant_id, it.qty)
    else moveStock({ variantId: it.variant_id, type: 'sale', qty: -it.qty, unitCost: cost, refType: 'sale', refId: sale.id, note: sale.invoice_no, date: sale.date, allowNegative: !!sale.is_preorder })
  }
}
/** Move a sale to a new status, applying/undoing reservation and stock effects. */
export function transition(saleId: number, newStatus: string, userId?: number, note?: string | null) {
  if (!STATUSES.includes(newStatus)) throw bad('Unknown status')
  const sale = get<any>('SELECT * FROM sales WHERE id=?', saleId); if (!sale) throw notFound('Sale')
  const items = all<any>('SELECT * FROM sale_items WHERE sale_id=?', saleId)
  const og = groupOf(sale.status), ng = groupOf(newStatus)
  if (ng === 'NONE' && get('SELECT 1 x FROM returns WHERE sale_id=?', saleId)) throw bad('This sale has returns/exchanges and cannot be cancelled')
  if (og !== ng) { leaveGroup(sale, items, og); enterGroup(sale, items, ng) }
  run('UPDATE sales SET status=?, updated_at=CURRENT_TIMESTAMP WHERE id=?', newStatus, saleId)
  if (sale.status !== newStatus) addEvent(saleId, newStatus, note ?? null, userId)
}

// ---------- totals ----------
export function calcTotals(subtotal: number, discount: number, delivery: number) {
  const base = Math.max(0, subtotal - discount)
  const tax = getSetting('tax_enabled') === '1' ? r2(base * num(getSetting('tax_percent')) / 100) : 0
  return { tax, total: r2(base + delivery + tax) }
}
function resolveDiscount(subtotal: number, input: any) {
  let d = input.discount_type === 'percent' ? subtotal * num(input.discount) / 100 : num(input.discount)
  let coupon: any = null
  if (input.coupon_code) { const c = applyCoupon(input.coupon_code, subtotal); coupon = c.coupon; d += c.discount }
  return { discount: r2(Math.min(Math.max(d, 0), subtotal)), coupon }
}
function resolveItems(list: any[]) {
  if (!Array.isArray(list) || !list.length) throw bad('Add at least one product')
  return list.map((i) => {
    const v = get<any>(`SELECT v.id,v.color,v.size,p.name,p.selling_price,p.discount_price,p.archived FROM variants v JOIN products p ON p.id=v.product_id WHERE v.id=?`, num(i.variant_id))
    if (!v) throw bad('Product variant not found')
    const q = Math.floor(num(i.qty)); if (q <= 0) throw bad('Quantity must be at least 1')
    const price = i.price === undefined || i.price === null || i.price === '' ? (v.discount_price ?? v.selling_price) : num(i.price)
    if (price < 0) throw bad('Invalid price')
    return { variant_id: v.id, name: v.name, color: v.color, size: v.size, qty: q, price }
  })
}
function resolveCustomer(c: any) {
  c = c || {}
  if (c.id) { const row = get<any>('SELECT * FROM customers WHERE id=?', num(c.id)); if (!row) throw bad('Customer not found'); return { id: row.id, name: row.name, phone: row.phone, address: str(c.address) ?? row.address } }
  const name = str(c.name), phone = str(c.phone), address = str(c.address)
  if (c.save && (name || phone)) {
    const r = run('INSERT INTO customers(name,phone,address,email) VALUES (?,?,?,?)', name || phone, phone, address, str(c.email))
    return { id: r.id, name: name || phone, phone, address }
  }
  return { id: null, name, phone, address }
}
function insertPayments(saleId: number, customerId: number | null, list: any[], defaultKind: string, date: string, userId?: number) {
  const methods = paymentMethods(); let sum = 0
  for (const p of list || []) {
    const amt = r2(num(p.amount)); if (amt <= 0) continue
    const method = String(p.method || 'cash'); if (!methods.includes(method)) throw bad(`Unknown payment method "${method}"`)
    run('INSERT INTO payments(sale_id,customer_id,amount,method,kind,date,note,created_by) VALUES (?,?,?,?,?,?,?,?)', saleId, customerId, amt, method, p.kind || defaultKind, date, str(p.note), userId ?? null)
    sum += amt
  }
  return sum
}

// ---------- create ----------
export function createSale(input: any, kind: 'pos' | 'order', userId?: number) {
  return tx(() => {
    initFlow()
    const items = resolveItems(input.items)
    const subtotal = r2(items.reduce((a, i) => a + i.qty * i.price, 0))
    const { discount, coupon } = resolveDiscount(subtotal, input)
    const delivery = Math.max(0, num(input.delivery_charge))
    const { tax, total } = calcTotals(subtotal, discount, delivery)
    const cust = resolveCustomer(input.customer)
    const date = str(input.date) || localDate()
    const channel = kind === 'pos' ? 'pos' : (['facebook', 'instagram', 'whatsapp', 'direct'].includes(input.channel) ? input.channel : 'direct')
    const status = kind === 'pos' ? 'delivered' : 'pending'
    const preorder = kind === 'order' && input.is_preorder ? 1 : 0
    const payTotal = (input.payments || []).reduce((a: number, p: any) => a + Math.max(0, num(p.amount)), 0)
    if (payTotal > total + 0.01) throw bad('Payment is more than the total')
    const invoice = nextNumber(kind === 'pos' ? 'sale' : 'order')
    const r = run(`INSERT INTO sales(invoice_no,kind,customer_id,customer_name,customer_phone,customer_address,date,channel,is_preorder,status,subtotal,discount,coupon_code,delivery_charge,tax,total,tracking_no,courier,campaign_id,notes,created_by)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, invoice, kind, cust.id, cust.name, cust.phone, cust.address, date, channel, preorder, status, subtotal, discount, coupon?.code ?? null, delivery, tax, total,
      str(input.tracking_no), str(input.courier), input.campaign_id ? num(input.campaign_id) : null, str(input.notes), userId ?? null)
    const saleId = r.id
    const rows: any[] = []
    for (const i of items) { const ir = run('INSERT INTO sale_items(sale_id,variant_id,name,color,size,qty,price,cost) VALUES (?,?,?,?,?,?,?,0)', saleId, i.variant_id, i.name, i.color, i.size, i.qty, i.price); rows.push({ ...i, id: ir.id, cost: 0 }) }
    const sale = { id: saleId, invoice_no: invoice, date, is_preorder: preorder }
    enterGroup(sale, rows, groupOf(status))
    insertPayments(saleId, cust.id, input.payments, kind === 'order' ? 'advance' : 'payment', date, userId)
    if (coupon) run('UPDATE coupons SET used = used + 1 WHERE id=?', coupon.id)
    addEvent(saleId, status, kind === 'pos' ? 'POS sale' : 'Order created', userId)
    return { id: saleId, invoice_no: invoice, total }
  })
}

/** Replace items/amounts of an order (only while pending/confirmed). */
export function editOrder(saleId: number, input: any, userId?: number) {
  return tx(() => {
    const sale = get<any>('SELECT * FROM sales WHERE id=?', saleId); if (!sale) throw notFound('Order')
    const fields: Record<string, any> = {}
    if ('notes' in input) fields.notes = str(input.notes)
    if ('tracking_no' in input) fields.tracking_no = str(input.tracking_no)
    if ('courier' in input) fields.courier = str(input.courier)
    if (input.channel && sale.kind === 'order') fields.channel = input.channel
    if ('campaign_id' in input) fields.campaign_id = input.campaign_id ? num(input.campaign_id) : null
    if (input.customer) { const c = resolveCustomer(input.customer); Object.assign(fields, { customer_id: c.id, customer_name: c.name, customer_phone: c.phone, customer_address: c.address }) }
    const editable = ['pending', 'confirmed'].includes(sale.status)
    if (input.items || 'delivery_charge' in input || 'discount' in input) {
      if (!editable) throw bad('Items and amounts can only be changed while the order is pending or confirmed')
      const oldItems = all<any>('SELECT * FROM sale_items WHERE sale_id=?', saleId)
      let subtotal = sale.subtotal
      if (input.items) {
        leaveGroup(sale, oldItems, groupOf(sale.status))
        run('DELETE FROM sale_items WHERE sale_id=?', saleId)
        const items = resolveItems(input.items); const rows: any[] = []
        for (const i of items) { const ir = run('INSERT INTO sale_items(sale_id,variant_id,name,color,size,qty,price,cost) VALUES (?,?,?,?,?,?,?,0)', saleId, i.variant_id, i.name, i.color, i.size, i.qty, i.price); rows.push({ ...i, id: ir.id, cost: 0 }) }
        subtotal = r2(items.reduce((a, i) => a + i.qty * i.price, 0))
        enterGroup(sale, rows, groupOf(sale.status))
      }
      const discount = 'discount' in input ? r2(Math.min(Math.max(input.discount_type === 'percent' ? subtotal * num(input.discount) / 100 : num(input.discount), 0), subtotal)) : Math.min(sale.discount, subtotal)
      const delivery = 'delivery_charge' in input ? Math.max(0, num(input.delivery_charge)) : sale.delivery_charge
      const { tax, total } = calcTotals(subtotal, discount, delivery)
      Object.assign(fields, { subtotal, discount, delivery_charge: delivery, tax, total })
    }
    const keys = Object.keys(fields)
    if (keys.length) run(`UPDATE sales SET ${keys.map(k => k + '=?').join(',')}, updated_at=CURRENT_TIMESTAMP WHERE id=?`, ...keys.map(k => fields[k]), saleId)
    if (input.items) addEvent(saleId, sale.status, 'Order edited', userId)
    return { ok: true }
  })
}

// ---------- payments ----------
export const netPaid = (saleId: number) => get<any>('SELECT COALESCE(SUM(amount),0) s FROM payments WHERE sale_id=?', saleId)!.s as number
export function addPayment(saleId: number, p: any, userId?: number) {
  const sale = get<any>('SELECT * FROM v_sales WHERE id=?', saleId); if (!sale) throw notFound('Sale')
  const amt = r2(num(p.amount)); if (amt <= 0) throw bad('Enter an amount')
  if (['cancelled', 'returned'].includes(sale.status)) throw bad('This sale is cancelled/returned')
  if (amt > sale.due + 0.01) throw bad(`Amount is more than the due (${sale.due})`)
  const method = String(p.method || 'cash'); if (!paymentMethods().includes(method)) throw bad('Unknown payment method')
  return run('INSERT INTO payments(sale_id,customer_id,amount,method,kind,date,note,created_by) VALUES (?,?,?,?,?,?,?,?)', saleId, sale.customer_id, amt, method, 'payment', str(p.date) || localDate(), str(p.note), userId ?? null)
}
export function refundPayment(saleId: number, amount: number, method: string, userId?: number, note?: string | null) {
  const sale = get<any>('SELECT * FROM sales WHERE id=?', saleId); if (!sale) throw notFound('Sale')
  amount = r2(amount); if (amount <= 0) throw bad('Enter refund amount')
  if (amount > netPaid(saleId) + 0.01) throw bad('Refund is more than the amount paid')
  if (!paymentMethods().includes(method)) throw bad('Unknown payment method')
  run("INSERT INTO payments(sale_id,customer_id,amount,method,kind,date,note,created_by) VALUES (?,?,?,?,'refund',?,?,?)", saleId, sale.customer_id, -amount, method, localDate(), note ?? 'Refund', userId ?? null)
}
/** Refund everything paid on a sale so net paid = 0. Uses one method if given, else the original method(s). */
export function refundAll(saleId: number, method?: string | null, userId?: number, note = 'Refund (sale cancelled)') {
  const sale = get<any>('SELECT * FROM sales WHERE id=?', saleId)
  const rows = all<any>('SELECT method, SUM(amount) s FROM payments WHERE sale_id=? GROUP BY method HAVING s > 0.005', saleId)
  const total = rows.reduce((a, r) => a + r.s, 0)
  if (total <= 0) return 0
  const list = method ? [{ method, s: total }] : rows
  for (const r of list) run("INSERT INTO payments(sale_id,customer_id,amount,method,kind,date,note,created_by) VALUES (?,?,?,?,'refund',?,?,?)", saleId, sale.customer_id, -r2(r.s), r.method, localDate(), note, userId ?? null)
  return total
}
export function cancelSale(saleId: number, opts: { refund?: boolean; refund_method?: string | null; status?: string }, userId?: number) {
  return tx(() => {
    const sale = get<any>('SELECT * FROM sales WHERE id=?', saleId); if (!sale) throw notFound('Sale')
    const status = opts.status || 'cancelled'
    if (['cancelled', 'returned'].includes(sale.status)) throw bad('Already cancelled/returned')
    transition(saleId, status, userId)
    let refunded = 0
    if (opts.refund !== false) refunded = refundAll(saleId, opts.refund_method, userId, `Refund (${status})`)
    return { ok: true, refunded }
  })
}

// ---------- detail ----------
export function saleDetail(id: number) {
  initFlow()
  const sale = get<any>('SELECT * FROM v_sales WHERE id=?', id); if (!sale) throw notFound('Sale')
  const items = all<any>(`SELECT si.*, COALESCE(NULLIF(v.sku,''),p.sku) sku, json_extract(p.images,'$[0]') image,
      COALESCE((SELECT SUM(ri.qty) FROM return_items ri JOIN returns r ON r.id=ri.return_id WHERE r.sale_id=si.sale_id AND ri.variant_id=si.variant_id AND ri.direction='in'),0) returned_qty
    FROM sale_items si LEFT JOIN variants v ON v.id=si.variant_id LEFT JOIN products p ON p.id=v.product_id WHERE si.sale_id=? ORDER BY si.id`, id)
  const payments = all<any>('SELECT * FROM payments WHERE sale_id=? ORDER BY id', id)
  const customer = sale.customer_id ? get<any>('SELECT c.*, d.due customer_due FROM customers c JOIN v_customer_due d ON d.customer_id=c.id WHERE c.id=?', sale.customer_id) : null
  const returns = all<any>('SELECT * FROM returns WHERE sale_id=? ORDER BY id', id).map(r => ({ ...r, items: all('SELECT ri.*, p.name, v.color, v.size FROM return_items ri JOIN variants v ON v.id=ri.variant_id JOIN products p ON p.id=v.product_id WHERE ri.return_id=?', r.id) }))
  const events = all<any>('SELECT e.*, u.username FROM order_events e LEFT JOIN users u ON u.id=e.user_id WHERE e.sale_id=? ORDER BY e.id', id)
  const creator = sale.created_by ? get<any>('SELECT name,username FROM users WHERE id=?', sale.created_by) : null
  return { sale, items, payments, customer, returns, events, creator }
}

// ---------- returns & exchanges ----------
export function createReturn(input: any, userId?: number) {
  return tx(() => {
    const sale = get<any>('SELECT * FROM sales WHERE id=?', num(input.sale_id)); if (!sale) throw notFound('Sale')
    if (!['shipped', 'delivered'].includes(sale.status)) throw bad('Only shipped/delivered sales can have returns or exchanges')
    const kind = ['return', 'size_exchange', 'color_exchange', 'product_exchange'].includes(input.kind) ? input.kind : 'return'
    const ins: any[] = (input.items_in || []).filter((i: any) => num(i.qty) > 0)
    const outs: any[] = (input.items_out || []).filter((i: any) => num(i.qty) > 0)
    if (!ins.length) throw bad('Select at least one product being returned')
    if (kind !== 'return' && !outs.length) throw bad('Select the replacement product for the exchange')
    if (kind === 'return' && outs.length) throw bad('A plain return has no replacement items')
    const date = str(input.date) || localDate()
    const lines: any[] = []
    for (const i of ins) {
      const vid = num(i.variant_id)
      const sold = get<any>('SELECT SUM(qty) q, SUM(qty*price) amt, SUM(qty*cost) c FROM sale_items WHERE sale_id=? AND variant_id=?', sale.id, vid)
      if (!sold?.q) throw bad('Returned item was not on this sale')
      const already = get<any>("SELECT COALESCE(SUM(ri.qty),0) q FROM return_items ri JOIN returns r ON r.id=ri.return_id WHERE r.sale_id=? AND ri.variant_id=? AND ri.direction='in'", sale.id, vid)!.q
      const q = Math.floor(num(i.qty))
      if (q > sold.q - already) throw bad(`Cannot return ${q}: only ${sold.q - already} left to return for that item`)
      lines.push({ variant_id: vid, direction: 'in', qty: q, price: sold.amt / sold.q, cost: sold.c / sold.q, condition: i.condition === 'damaged' ? 'damaged' : 'restock' })
    }
    for (const o of outs) {
      const v = get<any>('SELECT v.id, p.purchase_price, p.selling_price, p.discount_price FROM variants v JOIN products p ON p.id=v.product_id WHERE v.id=?', num(o.variant_id)); if (!v) throw bad('Replacement variant not found')
      lines.push({ variant_id: v.id, direction: 'out', qty: Math.floor(num(o.qty)), price: o.price === undefined || o.price === '' || o.price === null ? (v.discount_price ?? v.selling_price) : num(o.price), cost: v.purchase_price, condition: 'restock' })
    }
    const sum = (f: (l: any) => boolean, g: (l: any) => number) => lines.filter(f).reduce((a, l) => a + g(l), 0)
    const adjustment = r2(sum(l => l.direction === 'out', l => l.qty * l.price) - sum(l => l.direction === 'in', l => l.qty * l.price))
    const cogsAdj = r2(sum(l => l.direction === 'out', l => l.qty * l.cost) - sum(l => l.direction === 'in' && l.condition === 'restock', l => l.qty * l.cost))
    const refund = Math.max(0, r2(num(input.refund_amount)))
    if (refund > netPaid(sale.id) + 0.01) throw bad('Refund is more than the amount paid on this sale')
    const rr = run('INSERT INTO returns(sale_id,customer_id,kind,reason,date,adjustment,cogs_adjustment,refund_amount,refund_method,note,created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
      sale.id, sale.customer_id, kind, str(input.reason), date, adjustment, cogsAdj, refund, refund > 0 ? String(input.refund_method || 'cash') : null, str(input.note), userId ?? null)
    for (const l of lines) {
      run('INSERT INTO return_items(return_id,variant_id,direction,qty,price,cost,condition) VALUES (?,?,?,?,?,?,?)', rr.id, l.variant_id, l.direction, l.qty, l.price, l.cost, l.condition)
      const base = { variantId: l.variant_id, unitCost: l.cost, refType: 'return', refId: rr.id, userId, date, note: `${sale.invoice_no} ${kind.replace('_', ' ')}` }
      if (l.direction === 'in') {
        moveStock({ ...base, type: 'return', qty: l.qty })
        if (l.condition === 'damaged') moveStock({ ...base, type: 'damaged', qty: -l.qty, note: `${sale.invoice_no} returned damaged` })
      } else moveStock({ ...base, type: 'exchange_out', qty: -l.qty })
    }
    if (refund > 0) refundPayment(sale.id, refund, String(input.refund_method || 'cash'), userId, `Refund for ${kind.replace('_', ' ')} #${rr.id}`)
    if (num(input.collect_amount) > 0) insertPayments(sale.id, sale.customer_id, [{ amount: input.collect_amount, method: input.collect_method || 'cash', kind: 'payment', note: `Exchange difference #${rr.id}` }], 'payment', date, userId)
    addEvent(sale.id, sale.status, `${kind.replace('_', ' ')} #${rr.id} recorded`, userId)
    return { id: rr.id, adjustment }
  })
}

// ---------- routes shared by /api/sales and /api/orders ----------
export function commonRoutes(r: Router) {
  r.get('/:id', (e) => saleDetail(num(getRouterParam(e, 'id'))))
  r.post('/:id/payments', async (e) => { const id = num(getRouterParam(e, 'id')); const b = await body(e); return tx(() => { addPayment(id, b, uid(e)); return { ok: true } }) })
  r.post('/:id/refund', async (e) => { const id = num(getRouterParam(e, 'id')); const b = await body(e); return tx(() => { refundPayment(id, num(b.amount), String(b.method || 'cash'), uid(e), str(b.note)); return { ok: true } }) })
  r.post('/:id/cancel', async (e) => { const b = await body(e); return cancelSale(num(getRouterParam(e, 'id')), { refund: b.refund !== false, refund_method: str(b.refund_method) }, uid(e)) })
}

export const LIST_COLS = `s.id, s.invoice_no, s.kind, s.date, s.status, s.channel, s.is_preorder, s.customer_id, s.customer_name, s.customer_phone, s.total, s.paid, s.return_adj, s.due, s.tracking_no, s.courier,
  s.total + s.return_adj AS net_total, (SELECT GROUP_CONCAT(DISTINCT method) FROM payments WHERE sale_id=s.id AND amount>0) AS methods`
