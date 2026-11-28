import { randomBytes } from 'node:crypto'
import { defineApi, body, qs, bad, num, str } from '../../utils/api'
import { all, get, run, tx, today } from '../../utils/db'
import { paymentMethods } from '../../utils/settings'
import { summary, balances, receivables, payables, pnl, ledger, stripTag, rng } from '../../utils/finance'

export default defineApi('/api/finance', r => {
  r.get('/summary', (e) => {
    const q = qs(e); const s = summary(q.from, q.to); const b = balances()
    const bal = (m: string) => b.find(x => x.method === m)?.balance ?? 0
    return { ...s, cash: bal('cash'), bank: bal('bank'), bkash: bal('bkash'), nagad: bal('nagad'), balances: b, receivables: receivables(), payables: payables() }
  })
  r.get('/accounts', () => ({ balances: balances(), methods: paymentMethods() }))
  r.get('/transactions', () => all('SELECT * FROM transactions ORDER BY date DESC, id DESC LIMIT 500').map((t: any) => ({ ...t, note: stripTag(t.note) })))
  r.post('/transactions', async (e) => {
    const b = await body(e); const amount = num(b.amount); const type = String(b.type || '')
    if (amount <= 0) throw bad('Amount must be greater than 0')
    const date = str(b.date) || today(); const note = str(b.note) || ''
    const methods = paymentMethods(); const acc = String(b.account || 'cash')
    if (!methods.includes(acc)) throw bad('Unknown account')
    return tx(() => {
      if (type === 'transfer') {
        const to = String(b.to_account || ''); if (!methods.includes(to) || to === acc) throw bad('Choose a different destination account')
        const t = randomBytes(4).toString('hex')
        run('INSERT INTO transactions(account,amount,type,note,date) VALUES (?,?,?,?,?)', acc, -amount, 'transfer', `${note} (to ${to})|t=${t}`, date)
        run('INSERT INTO transactions(account,amount,type,note,date) VALUES (?,?,?,?,?)', to, amount, 'transfer', `${note} (from ${acc})|t=${t}`, date)
      } else if (['capital', 'other_income'].includes(type)) run('INSERT INTO transactions(account,amount,type,note,date) VALUES (?,?,?,?,?)', acc, amount, type, note, date)
      else if (['withdrawal'].includes(type)) run('INSERT INTO transactions(account,amount,type,note,date) VALUES (?,?,?,?,?)', acc, -amount, type, note, date)
      else throw bad('Unknown transaction type')
      return { ok: true }
    })
  })
  r.delete('/transactions/:id', (e) => {
    const t = get<any>('SELECT * FROM transactions WHERE id=?', getRouterParam(e, 'id')); if (!t) throw bad('Not found', 404)
    const m = String(t.note || '').match(/\|t=([a-z0-9]+)$/)
    if (m) run("DELETE FROM transactions WHERE note LIKE ?", '%|t=' + m[1]); else run('DELETE FROM transactions WHERE id=?', t.id)
    return { ok: true }
  })
  r.get('/ledger', (e) => { const q = qs(e); return ledger(q.account || undefined, q.from, q.to) })
  r.get('/daily', (e) => {
    const date = qs(e).date || today(); const s = summary(date, date); const l = ledger(undefined, date, date)
    return { date, ...s, money_in: l.rows.reduce((a: number, x: any) => a + x.income, 0), money_out: l.rows.reduce((a: number, x: any) => a + x.expense, 0), ledger: l.rows }
  })
  r.get('/monthly', (e) => {
    const month = qs(e).month || today().slice(0, 7); const from = month + '-01'; const to = month + '-31'
    const days = new Set<string>()
    const s = rng('s.date', from, to)
    const sales = all<any>(`SELECT s.date, SUM(s.total-s.tax) rev, SUM((SELECT COALESCE(SUM(qty*cost),0) FROM sale_items WHERE sale_id=s.id)) cogs, COUNT(*) n FROM sales s WHERE s.status='delivered'${s.sql} GROUP BY s.date`, ...s.p)
    const ret = all<any>('SELECT date, SUM(adjustment) adj, SUM(cogs_adjustment) cadj FROM returns WHERE date>=? AND date<=? GROUP BY date', from, to)
    const exp = all<any>('SELECT date, SUM(amount) v FROM expenses WHERE date>=? AND date<=? GROUP BY date', from, to)
    const loss = all<any>("SELECT date, SUM(-qty*COALESCE(unit_cost,0)) v FROM stock_movements WHERE type IN ('damaged','lost') AND COALESCE(ref_type,'')<>'return' AND date>=? AND date<=? GROUP BY date", from, to)
    const M: Record<string, any> = {}
    const row = (d: string) => (M[d] ||= { date: d, sales: 0, revenue: 0, cogs: 0, expenses: 0, losses: 0 })
    sales.forEach(x => { const o = row(x.date); o.sales = x.n; o.revenue += x.rev; o.cogs += x.cogs })
    ret.forEach(x => { const o = row(x.date); o.revenue += x.adj; o.cogs += x.cadj })
    exp.forEach(x => { row(x.date).expenses += x.v }); loss.forEach(x => { row(x.date).losses += x.v })
    const rows = Object.values(M).sort((a: any, b: any) => a.date.localeCompare(b.date)).map((o: any) => ({ ...o, gross_profit: o.revenue - o.cogs, net_profit: o.revenue - o.cogs - o.expenses - o.losses }))
    return { month, rows, summary: summary(from, to) }
  })
  r.get('/pnl', (e) => { const q = qs(e); return pnl(q.from, q.to) })
})
