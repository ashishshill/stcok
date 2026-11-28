import { defineApi, qs, body, like, num, str, bad, notFound, uid } from '../../utils/api'
import { all, get, run, tx, localDate } from '../../utils/db'
import { paymentMethods } from '../../utils/settings'

const STATS = `(SELECT COUNT(*) FROM sales s WHERE s.customer_id=c.id AND s.status NOT IN ('cancelled','returned')) AS orders,
  (SELECT COALESCE(SUM(total+return_adj),0) FROM v_sales s WHERE s.customer_id=c.id AND s.status='delivered') AS spending, d.due`

export default defineApi('/api/customers', r => {
  r.get('/', (e) => {
    const q = qs(e); const w = ['1=1']; const p: any[] = []
    if (q.q) { w.push('(c.name LIKE ? OR c.phone LIKE ? OR c.email LIKE ?)'); p.push(like(q.q), like(q.q), like(q.q)) }
    if (q.type) { w.push('c.type=?'); p.push(q.type) }
    return all(`SELECT c.*, ${STATS} FROM customers c JOIN v_customer_due d ON d.customer_id=c.id WHERE ${w.join(' AND ')} ORDER BY c.name LIMIT 1000`, ...p)
  })
  r.get('/:id', (e) => {
    const id = num(getRouterParam(e, 'id'))
    const c = get<any>(`SELECT c.*, ${STATS} FROM customers c JOIN v_customer_due d ON d.customer_id=c.id WHERE c.id=?`, id); if (!c) throw notFound('Customer')
    const sales = all('SELECT id,invoice_no,kind,date,status,total,paid,return_adj,due,channel FROM v_sales WHERE customer_id=? ORDER BY date DESC, id DESC', id)
    return { customer: c, sales }
  })
  r.get('/:id/ledger', (e) => {
    const id = num(getRouterParam(e, 'id'))
    const live = "status NOT IN ('cancelled','returned')"
    const rows: any[] = [
      ...all<any>(`SELECT date, created_at, 'Sale ' || invoice_no AS description, 'sale' AS type, total AS debit, 0 AS credit, id AS sale_id FROM sales WHERE customer_id=? AND ${live}`, id),
      ...all<any>(`SELECT r.date, r.created_at, 'Return/exchange #' || r.id || ' (' || s.invoice_no || ')' AS description, 'return' AS type, MAX(r.adjustment,0) AS debit, MAX(-r.adjustment,0) AS credit, s.id AS sale_id FROM returns r JOIN sales s ON s.id=r.sale_id WHERE s.customer_id=? AND s.status NOT IN ('cancelled','returned')`, id),
      ...all<any>(`SELECT p.date, p.created_at, CASE WHEN p.amount<0 THEN 'Refund' ELSE 'Payment' END || ' (' || p.method || ')' || COALESCE(' - ' || s.invoice_no,' - due collection') AS description, p.kind AS type, MAX(-p.amount,0) AS debit, MAX(p.amount,0) AS credit, p.sale_id FROM payments p LEFT JOIN sales s ON s.id=p.sale_id WHERE p.customer_id=? AND (p.sale_id IS NULL OR s.status NOT IN ('cancelled','returned'))`, id)
    ]
    rows.sort((a, b) => (a.date + (a.created_at || '')).localeCompare(b.date + (b.created_at || '')))
    let bal = 0
    return rows.map(x => ({ ...x, balance: (bal += x.debit - x.credit) }))
  })
  const save = (id: number | null, b: any, force: boolean) => {
    const name = str(b.name); if (!name) throw bad('Customer name is required')
    const phone = str(b.phone)
    if (phone && !force) {
      const dup = get<any>('SELECT id,name FROM customers WHERE phone=? AND id<>?', phone, id ?? 0)
      if (dup) throw createError({ statusCode: 409, statusMessage: `Phone already used by ${dup.name}`, message: `Phone already used by ${dup.name}` })
    }
    const type = b.type === 'vip' ? 'vip' : 'regular'
    if (id) { run('UPDATE customers SET name=?,phone=?,address=?,email=?,type=?,notes=? WHERE id=?', name, phone, str(b.address), str(b.email), type, str(b.notes), id); return { id } }
    return { id: run('INSERT INTO customers(name,phone,address,email,type,notes) VALUES (?,?,?,?,?,?)', name, phone, str(b.address), str(b.email), type, str(b.notes)).id }
  }
  r.post('/', async (e) => { const b = await body(e); return save(null, b, !!b.force) })
  r.put('/:id', async (e) => { const b = await body(e); return save(num(getRouterParam(e, 'id')), b, !!b.force) })
  r.delete('/:id', (e) => {
    const id = num(getRouterParam(e, 'id'))
    if (get('SELECT 1 x FROM sales WHERE customer_id=?', id) || get('SELECT 1 x FROM payments WHERE customer_id=?', id)) throw bad('This customer has sales/payments and cannot be deleted')
    run('DELETE FROM customers WHERE id=?', id); return { ok: true }
  })
  // general due collection (not tied to one sale). v_customer_due subtracts these.
  r.post('/:id/payments', async (e) => {
    const id = num(getRouterParam(e, 'id')); const b = await body(e); const amt = num(b.amount)
    if (!get('SELECT 1 x FROM customers WHERE id=?', id)) throw notFound('Customer')
    if (amt <= 0) throw bad('Enter an amount')
    const method = String(b.method || 'cash'); if (!paymentMethods().includes(method)) throw bad('Unknown payment method')
    run("INSERT INTO payments(sale_id,customer_id,amount,method,kind,date,note,created_by) VALUES (NULL,?,?,?,'due_collection',?,?,?)", id, amt, method, str(b.date) || localDate(), str(b.note), uid(e))
    return { ok: true }
  })
})
