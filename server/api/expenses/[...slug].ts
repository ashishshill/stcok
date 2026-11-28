import { defineApi, body, qs, bad, num, str, uid, like } from '../../utils/api'
import { all, get, run, today } from '../../utils/db'
import { rng, expensesByCategory } from '../../utils/finance'

function clean(b: any) {
  const category = str(b.category); if (!category) throw bad('Category is required')
  const amount = num(b.amount); if (amount <= 0) throw bad('Amount must be greater than 0')
  return { category, amount, date: str(b.date) || today(), method: str(b.method) || 'cash', campaign_id: b.campaign_id ? num(b.campaign_id) : null, note: str(b.note) }
}
export default defineApi('/api/expenses', r => {
  r.get('/list', (e) => {
    const q = qs(e); const d = rng('e.date', q.from, q.to); let w = d.sql; const p = [...d.p]
    if (q.category) { w += ' AND e.category=?'; p.push(q.category) }
    if (q.method) { w += ' AND e.method=?'; p.push(q.method) }
    if (q.q) { w += ' AND (e.note LIKE ? OR e.category LIKE ?)'; p.push(like(q.q), like(q.q)) }
    const rows = all(`SELECT e.*, c.name campaign FROM expenses e LEFT JOIN campaigns c ON c.id=e.campaign_id WHERE 1=1${w} ORDER BY e.date DESC, e.id DESC LIMIT 1000`, ...p)
    const total = rows.reduce((a: number, x: any) => a + x.amount, 0)
    const byCat: Record<string, number> = {}; rows.forEach((x: any) => { byCat[x.category] = (byCat[x.category] || 0) + x.amount })
    return { rows, total, by_category: Object.entries(byCat).map(([category, total]) => ({ category, total })).sort((a, b) => b.total - a.total) }
  })
  r.get('/monthly', (e) => {
    const month = qs(e).month || today().slice(0, 7)
    const from = month + '-01'; const to = month + '-31'
    const rows = all('SELECT e.*, c.name campaign FROM expenses e LEFT JOIN campaigns c ON c.id=e.campaign_id WHERE e.date>=? AND e.date<=? ORDER BY e.date, e.id', from, to)
    const cats = expensesByCategory(from, to)
    return { month, categories: cats, rows, total: cats.reduce((a: number, x: any) => a + x.total, 0) }
  })
  r.get('/categories', () => all('SELECT * FROM expense_categories ORDER BY name'))
  r.post('/categories', async (e) => {
    const name = str((await body(e)).name); if (!name) throw bad('Name required')
    run('INSERT OR IGNORE INTO expense_categories(name) VALUES (?)', name); return { ok: true }
  })
  r.delete('/categories/:id', (e) => {
    const c = get<any>('SELECT * FROM expense_categories WHERE id=?', getRouterParam(e, 'id'))
    if (!c) throw bad('Not found', 404)
    if (get<any>('SELECT COUNT(*) c FROM expenses WHERE category=?', c.name).c) throw bad('Category is used by expenses; cannot delete')
    run('DELETE FROM expense_categories WHERE id=?', c.id); return { ok: true }
  })
  r.post('/create', async (e) => {
    const b = clean(await body(e))
    run('INSERT OR IGNORE INTO expense_categories(name) VALUES (?)', b.category)
    return { id: run('INSERT INTO expenses(category,amount,date,method,campaign_id,note,created_by) VALUES (?,?,?,?,?,?,?)', b.category, b.amount, b.date, b.method, b.campaign_id, b.note, uid(e)).id }
  })
  r.put('/update/:id', async (e) => {
    const b = clean(await body(e)); const id = getRouterParam(e, 'id')
    run('INSERT OR IGNORE INTO expense_categories(name) VALUES (?)', b.category)
    run('UPDATE expenses SET category=?,amount=?,date=?,method=?,campaign_id=?,note=? WHERE id=?', b.category, b.amount, b.date, b.method, b.campaign_id, b.note, id); return { ok: true }
  })
  r.delete('/remove/:id', (e) => { run('DELETE FROM expenses WHERE id=?', getRouterParam(e, 'id')); return { ok: true } })
})
