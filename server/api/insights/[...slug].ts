import { defineApi, qs, num } from '../../utils/api'
import { all, localDate } from '../../utils/db'
import { rng, summary, lowStockThreshold, stockValue } from '../../utils/finance'
import { getSetting } from '../../utils/settings'

function velocity(days: number) {
  const from = localDate(new Date(Date.now() - (days - 1) * 864e5))
  return all<any>(`SELECT v.id variant_id, p.id product_id, p.name, p.sku, v.color, v.size, v.stock, v.reserved, v.stock-v.reserved available, p.purchase_price cost,
      COALESCE((SELECT SUM(si.qty) FROM sale_items si JOIN sales s ON s.id=si.sale_id WHERE si.variant_id=v.id AND s.status IN ('delivered','shipped') AND s.date>=?),0) sold
    FROM variants v JOIN products p ON p.id=v.product_id WHERE v.archived=0 AND p.archived=0 ORDER BY p.name, v.color, CAST(v.size AS INTEGER)`, from).map(x => {
    const avg = x.sold / days; const left = avg > 0 ? x.available / avg : null
    return { ...x, avg_daily: Number(avg.toFixed(3)), days_left: left === null ? null : Number(left.toFixed(1)), stockout_date: left === null ? null : localDate(new Date(Date.now() + left * 864e5)) }
  })
}
export default defineApi('/api/insights', r => {
  r.get('/prediction', (e) => { const days = num(qs(e).days, 30); return { days, rows: velocity(days).sort((a, b) => (a.days_left ?? 1e9) - (b.days_left ?? 1e9)) } })
  r.get('/reorder', (e) => {
    const q = qs(e); const days = num(q.days, 30), lead = num(q.lead, 14), cover = num(q.cover, 30), thr = lowStockThreshold()
    const rows = velocity(days).map(x => ({ ...x, suggested: Math.max(0, Math.ceil(x.avg_daily * cover) - x.available) }))
      .filter(x => ((x.days_left !== null && x.days_left < lead) || x.available <= thr) && x.suggested > 0).sort((a, b) => (a.days_left ?? 1e9) - (b.days_left ?? 1e9))
    return { days, lead, cover, threshold: thr, rows }
  })
  r.get('/analysis', (e) => {
    const q = qs(e); const to = q.to || localDate(); const from = q.from || localDate(new Date(Date.now() - 29 * 864e5))
    const span = Math.max(1, Math.round((new Date(to).getTime() - new Date(from).getTime()) / 864e5) + 1)
    const pf = localDate(new Date(new Date(from).getTime() - span * 864e5)); const pt = localDate(new Date(new Date(from).getTime() - 864e5))
    const cur = summary(from, to), prev = summary(pf, pt); const out: string[] = []
    const M = (n: number) => '৳ ' + Math.round(n).toLocaleString('en-US')
    if (!cur.sales_count) return { from, to, insights: ['No delivered sales in this period yet, so there is nothing to analyse. Record some sales first.'] }
    out.push(`${cur.sales_count} sales, revenue ${M(cur.revenue)}, net profit ${M(cur.net_profit)} (${cur.margin.toFixed(1)}% margin) between ${from} and ${to}.`)
    if (prev.revenue > 0) { const g = ((cur.revenue - prev.revenue) / prev.revenue) * 100; out.push(`Revenue is ${g >= 0 ? 'up' : 'down'} ${Math.abs(g).toFixed(1)}% compared with the previous ${span} days (${M(prev.revenue)}).`) } else out.push('There is no sales data for the previous period to compare with.')
    const d = rng('s.date', from, to)
    const weeks = all<any>(`SELECT date(s.date,'weekday 0','-6 days') w, SUM(s.total) t FROM sales s WHERE s.status='delivered'${d.sql} GROUP BY w ORDER BY t DESC`, ...d.p)
    if (weeks.length > 1) out.push(`Best week started ${weeks[0].w} (${M(weeks[0].t)}); weakest week started ${weeks[weeks.length - 1].w} (${M(weeks[weeks.length - 1].t)}).`)
    const ch = all<any>(`SELECT channel, SUM(total) t, COUNT(*) n FROM sales s WHERE status='delivered'${d.sql} GROUP BY channel ORDER BY t DESC`, ...d.p)
    if (ch.length) out.push(`Best channel: ${ch[0].channel} with ${M(ch[0].t)} from ${ch[0].n} sales (${((ch[0].t / ch.reduce((a: number, x: any) => a + x.t, 0)) * 100).toFixed(0)}% of sales).`)
    const sz = all<any>(`SELECT si.size, SUM(si.qty) q FROM sale_items si JOIN sales s ON s.id=si.sale_id WHERE s.status='delivered' AND si.size<>''${d.sql} GROUP BY si.size ORDER BY q DESC LIMIT 1`, ...d.p)[0]
    if (sz) out.push(`Best-selling size: ${sz.size} (${sz.q} pairs).`)
    const col = all<any>(`SELECT si.color, SUM(si.qty) q FROM sale_items si JOIN sales s ON s.id=si.sale_id WHERE s.status='delivered' AND si.color<>''${d.sql} GROUP BY si.color ORDER BY q DESC LIMIT 1`, ...d.p)[0]
    if (col) out.push(`Best-selling colour: ${col.color} (${col.q} pairs).`)
    const top = all<any>(`SELECT p.name, SUM(si.qty) q FROM sale_items si JOIN sales s ON s.id=si.sale_id JOIN variants v ON v.id=si.variant_id JOIN products p ON p.id=v.product_id WHERE s.status='delivered'${d.sql} GROUP BY p.id ORDER BY q DESC LIMIT 1`, ...d.p)[0]
    if (top) out.push(`Best-selling product: ${top.name} (${top.q} pairs sold).`)
    const slow = all<any>(`SELECT p.name, SUM(v.stock*p.purchase_price) cap FROM products p JOIN variants v ON v.product_id=p.id WHERE p.archived=0 AND v.archived=0 AND v.stock>0
      AND NOT EXISTS (SELECT 1 FROM sale_items si JOIN sales s ON s.id=si.sale_id JOIN variants v2 ON v2.id=si.variant_id WHERE v2.product_id=p.id AND s.status='delivered'${d.sql}) GROUP BY p.id ORDER BY cap DESC`, ...d.p)
    if (slow.length) { const cap = slow.reduce((a: number, x: any) => a + x.cap, 0); out.push(`${slow.length} product(s) had no sales in this period but hold ${M(cap)} of stock (${((cap / (stockValue() || 1)) * 100).toFixed(0)}% of stock value). Biggest: ${slow.slice(0, 3).map((x: any) => x.name).join(', ')}.`) }
    const cust = all<any>(`SELECT COALESCE(c.name, s.customer_name,'Walk-in') name, SUM(s.total) t, COUNT(*) n FROM sales s LEFT JOIN customers c ON c.id=s.customer_id WHERE s.status='delivered' AND (s.customer_id IS NOT NULL OR s.customer_name IS NOT NULL)${d.sql} GROUP BY COALESCE(s.customer_id, s.customer_name) ORDER BY t DESC LIMIT 3`, ...d.p)
    if (cust.length) out.push(`Top customers: ${cust.map((c: any) => `${c.name} (${M(c.t)}, ${c.n} orders)`).join('; ')}.`)
    const low = all<any>(`SELECT p.name, SUM(si.qty*(si.price-si.cost)) pr, SUM(si.qty*si.price) rv FROM sale_items si JOIN sales s ON s.id=si.sale_id JOIN variants v ON v.id=si.variant_id JOIN products p ON p.id=v.product_id WHERE s.status='delivered'${d.sql} GROUP BY p.id HAVING rv>0 AND pr/rv<0.15 ORDER BY pr/rv LIMIT 3`, ...d.p)
    if (low.length) out.push(`Low-margin items (under 15% margin): ${low.map((x: any) => `${x.name} (${((x.pr / x.rv) * 100).toFixed(0)}%)`).join(', ')}. Consider raising the price or lowering the cost.`)
    if (cur.revenue > 0) { const ratio = (cur.expenses / cur.revenue) * 100; out.push(`Expenses are ${ratio.toFixed(1)}% of revenue${ratio > 30 ? ' — this is high; review the largest expense categories.' : '.'}`) }
    return { from, to, insights: out }
  })
})
