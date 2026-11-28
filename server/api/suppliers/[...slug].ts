import { defineApi, body, bad, notFound, qs, like, num, str } from '../../utils/api'
import { all, get, run, tx, today } from '../../utils/db'
import { paymentMethods } from '../../utils/settings'

function input(b: any) { const name = String(b.name || '').trim(); if (!name) throw bad('Supplier name is required'); return [name, str(b.phone), str(b.address), str(b.email), str(b.notes)] }

function ledger(id: number) {
  const ent: any[] = []
  for (const p of all<any>('SELECT id,invoice_no,date,total,shipping,additional FROM purchases WHERE supplier_id=?', id)) ent.push({ date: p.date, sort: p.id, type: 'Purchase', ref: p.invoice_no, purchase_id: p.id, note: '', debit: p.total, credit: 0 })
  for (const x of all<any>('SELECT r.id,r.date,r.amount,r.note,p.invoice_no,p.id pid FROM purchase_returns r JOIN purchases p ON p.id=r.purchase_id WHERE p.supplier_id=?', id)) ent.push({ date: x.date, sort: x.id, type: 'Purchase return', ref: x.invoice_no, purchase_id: x.pid, note: x.note || '', debit: 0, credit: x.amount })
  for (const x of all<any>('SELECT sp.id,sp.date,sp.amount,sp.method,sp.note,p.invoice_no,p.id pid FROM supplier_payments sp LEFT JOIN purchases p ON p.id=sp.purchase_id WHERE sp.supplier_id=?', id)) ent.push({ date: x.date, sort: x.id, type: 'Payment', ref: x.invoice_no || '', purchase_id: x.pid, note: [x.method, x.note].filter(Boolean).join(' · '), debit: 0, credit: x.amount })
  const order: any = { Purchase: 0, 'Purchase return': 1, Payment: 2 }
  ent.sort((a, b) => a.date.localeCompare(b.date) || order[a.type] - order[b.type] || a.sort - b.sort)
  let bal = 0
  for (const e of ent) { bal += e.debit - e.credit; e.balance = Math.round(bal * 100) / 100 }
  return ent
}

export default defineApi('/api/suppliers', r => {
  r.get('/', (e) => {
    const q = qs(e); const where = ['1=1']; const p: any[] = []
    if (q.active !== 'all') { where.push('s.active=?'); p.push(q.active === '0' ? 0 : 1) }
    if (q.q) { where.push('(s.name LIKE ? OR s.phone LIKE ? OR s.email LIKE ?)'); p.push(like(q.q), like(q.q), like(q.q)) }
    if (q.due === '1') where.push('d.due > 0.005')
    return all(`SELECT s.*, d.total_purchases, d.total_payments, d.due FROM suppliers s JOIN v_supplier_due d ON d.supplier_id=s.id WHERE ${where.join(' AND ')} ORDER BY s.name`, ...p)
  })
  r.post('/', async (e) => { const id = run('INSERT INTO suppliers(name,phone,address,email,notes) VALUES (?,?,?,?,?)', ...input(await body(e))).id; return get('SELECT * FROM suppliers WHERE id=?', id) })
  r.get('/:id', (e) => {
    const id = num(getRouterParam(e, 'id'))
    const s = get<any>('SELECT s.*, d.total_purchases, d.total_payments, d.due FROM suppliers s JOIN v_supplier_due d ON d.supplier_id=s.id WHERE s.id=?', id)
    if (!s) throw notFound('Supplier')
    const purchases = all('SELECT * FROM v_purchases WHERE supplier_id=? ORDER BY date DESC, id DESC', id)
    const payments = all(`SELECT sp.*, p.invoice_no FROM supplier_payments sp LEFT JOIN purchases p ON p.id=sp.purchase_id WHERE sp.supplier_id=? ORDER BY sp.date DESC, sp.id DESC`, id)
    return { supplier: s, ledger: ledger(id), purchases, payments, methods: paymentMethods() }
  })
  r.put('/:id', async (e) => { const id = num(getRouterParam(e, 'id')); run('UPDATE suppliers SET name=?,phone=?,address=?,email=?,notes=? WHERE id=?', ...input(await body(e)), id); return get('SELECT * FROM suppliers WHERE id=?', id) })
  r.post('/:id/toggle', (e) => { const id = num(getRouterParam(e, 'id')); run('UPDATE suppliers SET active = 1 - active WHERE id=?', id); return get('SELECT * FROM suppliers WHERE id=?', id) })
  // General payment to supplier, optionally linked to a purchase
  r.post('/:id/payments', async (e) => {
    const id = num(getRouterParam(e, 'id')); const b = await body(e)
    const amount = Math.round(num(b.amount) * 100) / 100
    if (amount <= 0) throw bad('Amount must be greater than zero')
    const s = get<any>('SELECT d.due FROM v_supplier_due d WHERE d.supplier_id=?', id); if (!s) throw notFound('Supplier')
    if (b.purchase_id) {
      const p = get<any>('SELECT due FROM v_purchases WHERE id=? AND supplier_id=?', num(b.purchase_id), id)
      if (!p) throw bad('Purchase not found for this supplier')
      if (amount > p.due + 0.005 && !b.force) throw bad(`Amount is more than the purchase due (${p.due})`)
    }
    if (amount > s.due + 0.005 && !b.force) throw bad(`Amount is more than supplier due (${s.due})`)
    const method = String(b.method || 'cash')
    run('INSERT INTO supplier_payments(supplier_id,purchase_id,amount,method,date,note) VALUES (?,?,?,?,?,?)', id, b.purchase_id ? num(b.purchase_id) : null, amount, method, b.date || today(), str(b.note))
    return { ok: true }
  })
})
