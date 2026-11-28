import { defineApi, body, qs, bad, num, str, uid } from '../../utils/api'
import { all, get, run, today } from '../../utils/db'
import { applyCoupon } from '../../utils/coupons'
import { rng } from '../../utils/finance'

const COGS = '(SELECT COALESCE(SUM(qty*cost),0) FROM sale_items WHERE sale_id=s.id)'
export default defineApi('/api/marketing', r => {
  // ---- campaigns ----
  r.get('/campaigns', () => all<any>(`SELECT c.*,
      COALESCE((SELECT SUM(amount) FROM expenses WHERE campaign_id=c.id),0) spend,
      (SELECT COUNT(*) FROM sales s WHERE s.campaign_id=c.id AND s.status='delivered') orders,
      COALESCE((SELECT SUM(s.total-s.tax) FROM sales s WHERE s.campaign_id=c.id AND s.status='delivered'),0) revenue,
      COALESCE((SELECT SUM(s.total-s.tax-${COGS}) FROM sales s WHERE s.campaign_id=c.id AND s.status='delivered'),0) profit_before_ads
    FROM campaigns c ORDER BY c.id DESC`).map(c => ({ ...c, net_profit: c.profit_before_ads - c.spend, roi: c.spend > 0 ? ((c.profit_before_ads - c.spend) / c.spend) * 100 : null, cost_per_order: c.orders ? c.spend / c.orders : null })))
  const camp = (b: any) => { const name = str(b.name); if (!name) throw bad('Name required'); return [name, str(b.platform) || 'facebook', str(b.start_date), str(b.end_date), num(b.budget), str(b.status) || 'active', str(b.notes)] }
  r.post('/campaigns', async (e) => ({ id: run('INSERT INTO campaigns(name,platform,start_date,end_date,budget,status,notes) VALUES (?,?,?,?,?,?,?)', ...camp(await body(e))).id }))
  r.put('/campaigns/:id', async (e) => { run('UPDATE campaigns SET name=?,platform=?,start_date=?,end_date=?,budget=?,status=?,notes=? WHERE id=?', ...camp(await body(e)), getRouterParam(e, 'id')); return { ok: true } })
  r.delete('/campaigns/:id', (e) => {
    const id = getRouterParam(e, 'id'); run('UPDATE sales SET campaign_id=NULL WHERE campaign_id=?', id); run('UPDATE expenses SET campaign_id=NULL WHERE campaign_id=?', id); run('DELETE FROM campaigns WHERE id=?', id); return { ok: true }
  })
  // ---- facebook boosting expenses ----
  r.get('/boosting', () => all("SELECT e.*, c.name campaign FROM expenses e LEFT JOIN campaigns c ON c.id=e.campaign_id WHERE e.category='Facebook Boosting' OR e.campaign_id IS NOT NULL ORDER BY e.date DESC, e.id DESC LIMIT 500"))
  r.post('/boosting', async (e) => {
    const b = await body(e); const amount = num(b.amount); if (amount <= 0) throw bad('Amount must be greater than 0')
    run('INSERT OR IGNORE INTO expense_categories(name) VALUES (?)', 'Facebook Boosting')
    return { id: run("INSERT INTO expenses(category,amount,date,method,campaign_id,note,created_by) VALUES ('Facebook Boosting',?,?,?,?,?,?)", amount, str(b.date) || today(), str(b.method) || 'cash', b.campaign_id ? num(b.campaign_id) : null, str(b.note), uid(e)).id }
  })
  // ---- channels / instagram ----
  r.get('/channels', (e) => {
    const q = qs(e); const d = rng('s.date', q.from, q.to)
    const channels = all<any>(`SELECT s.channel, COUNT(*) orders, SUM(s.total) total, SUM(s.total-s.tax-${COGS}) profit FROM sales s WHERE s.status='delivered'${d.sql} GROUP BY s.channel ORDER BY total DESC`, ...d.p)
    const insta_monthly = all(`SELECT substr(s.date,1,7) month, COUNT(*) orders, SUM(s.total) total FROM sales s WHERE s.status='delivered' AND s.channel='instagram'${d.sql} GROUP BY month ORDER BY month DESC`, ...d.p)
    const insta = all(`SELECT s.id, s.date, s.invoice_no, COALESCE((SELECT name FROM customers WHERE id=s.customer_id), s.customer_name,'') customer, s.total, s.status FROM sales s WHERE s.channel='instagram'${d.sql} ORDER BY s.date DESC, s.id DESC LIMIT 200`, ...d.p)
    return { channels, insta_monthly, insta }
  })
  // ---- coupons ----
  r.get('/coupons/validate', (e) => {
    const q = qs(e)
    try { const { discount, coupon } = applyCoupon(q.code, num(q.amount)); return { ok: true, discount, code: coupon.code, message: `Coupon applied: -${discount}` } }
    catch (err: any) { return { ok: false, discount: 0, message: err.statusMessage || err.message } }
  })
  r.get('/coupons', () => all('SELECT * FROM coupons ORDER BY id DESC'))
  const coupon = (b: any) => { const code = str(b.code)?.toUpperCase(); if (!code) throw bad('Code required'); if (num(b.value) <= 0) throw bad('Value must be greater than 0'); return [code, b.type === 'fixed' ? 'fixed' : 'percent', num(b.value), num(b.min_amount), b.max_uses ? num(b.max_uses) : null, str(b.start_date), str(b.end_date), b.active === false || b.active === 0 ? 0 : 1] }
  r.post('/coupons', async (e) => { try { return { id: run('INSERT INTO coupons(code,type,value,min_amount,max_uses,start_date,end_date,active) VALUES (?,?,?,?,?,?,?,?)', ...coupon(await body(e))).id } } catch (er: any) { throw er.statusCode ? er : bad('Coupon code already exists') } })
  r.put('/coupons/:id', async (e) => { run('UPDATE coupons SET code=?,type=?,value=?,min_amount=?,max_uses=?,start_date=?,end_date=?,active=? WHERE id=?', ...coupon(await body(e)), getRouterParam(e, 'id')); return { ok: true } })
  r.delete('/coupons/:id', (e) => { run('DELETE FROM coupons WHERE id=?', getRouterParam(e, 'id')); return { ok: true } })
  // ---- offers ----
  r.get('/offers', () => all('SELECT * FROM offers ORDER BY id DESC'))
  const offer = (b: any) => { const name = str(b.name); if (!name) throw bad('Name required'); if (num(b.value) <= 0) throw bad('Value must be greater than 0'); return [name, b.type === 'fixed' ? 'fixed' : 'percent', num(b.value), str(b.start_date), str(b.end_date), b.active === false || b.active === 0 ? 0 : 1, str(b.description)] }
  r.post('/offers', async (e) => ({ id: run('INSERT INTO offers(name,type,value,start_date,end_date,active,description) VALUES (?,?,?,?,?,?,?)', ...offer(await body(e))).id }))
  r.put('/offers/:id', async (e) => { run('UPDATE offers SET name=?,type=?,value=?,start_date=?,end_date=?,active=?,description=? WHERE id=?', ...offer(await body(e)), getRouterParam(e, 'id')); return { ok: true } })
  r.delete('/offers/:id', (e) => { run('DELETE FROM offers WHERE id=?', getRouterParam(e, 'id')); return { ok: true } })
  // ---- repeat customers / purchase frequency ----
  r.get('/repeat', () => {
    const rows = all<any>(`SELECT c.id, c.name, c.phone, c.type, COUNT(s.id) orders, SUM(s.total) spent, MIN(s.date) first_order, MAX(s.date) last_order,
        CASE WHEN COUNT(s.id)>1 THEN ROUND((julianday(MAX(s.date))-julianday(MIN(s.date)))*1.0/(COUNT(s.id)-1),1) END avg_days_between
      FROM customers c JOIN sales s ON s.customer_id=c.id AND s.status='delivered' GROUP BY c.id ORDER BY orders DESC, spent DESC`)
    const total = get<any>('SELECT COUNT(*) c FROM customers').c
    const repeat = rows.filter(x => x.orders >= 2).length; const one = rows.filter(x => x.orders === 1).length
    return { rows, segments: { total_customers: total, repeat, new_one_time: one, never_bought: total - rows.length, repeat_rate: rows.length ? (repeat / rows.length) * 100 : 0 } }
  })
})
