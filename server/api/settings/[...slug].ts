import { defineApi, body, bad, num } from '../../utils/api'
import { all, get, run } from '../../utils/db'
import { DEFAULT_SETTINGS } from '../../utils/seed'
import { allSettings, setSetting } from '../../utils/settings'
import { requireAdmin } from '../../utils/auth'

const LOCKED = new Set(['perm_sales', 'perm_inventory'])
const EXTRA = ['counter_sale', 'counter_order', 'counter_purchase']

export default defineApi('/api/settings', r => {
  r.get('/', (e) => { requireAdmin(e); const s = allSettings(); for (const k of EXTRA) s[k] ??= '0'; return s })
  r.put('/', async (e) => {
    requireAdmin(e); const b = await body(e)
    const methods = b.payment_methods !== undefined ? String(b.payment_methods).split(',').map((x: string) => x.trim().toLowerCase().replace(/\s+/g, '_')).filter(Boolean) : null
    if (methods && !methods.length) throw bad('At least one payment method is required')
    for (const [k, v] of Object.entries(b)) {
      if (LOCKED.has(k)) continue
      if (!(k in DEFAULT_SETTINGS) && !EXTRA.includes(k) && !k.startsWith('opening_')) continue
      setSetting(k, k === 'payment_methods' ? methods!.join(',') : String(v ?? ''))
    }
    return { ok: true }
  })
  // categories & brands management
  for (const [path, table] of [['categories', 'categories'], ['brands', 'brands']] as const) {
    r.get(`/${path}`, (e) => { requireAdmin(e); return all(`SELECT t.*, (SELECT COUNT(*) FROM products p WHERE p.${table === 'categories' ? 'category_id' : 'brand_id'}=t.id) products FROM ${table} t ORDER BY name`) })
    r.post(`/${path}`, async (e) => { requireAdmin(e); const n = String((await body(e)).name || '').trim(); if (!n) throw bad('Name required'); if (get(`SELECT 1 FROM ${table} WHERE name=? COLLATE NOCASE`, n)) throw bad('Already exists'); return run(`INSERT INTO ${table}(name) VALUES (?)`, n) })
    r.put(`/${path}/:id`, async (e) => { requireAdmin(e); const n = String((await body(e)).name || '').trim(); if (!n) throw bad('Name required'); run(`UPDATE ${table} SET name=? WHERE id=?`, n, num(getRouterParam(e, 'id'))); return { ok: true } })
    r.delete(`/${path}/:id`, (e) => {
      requireAdmin(e); const id = num(getRouterParam(e, 'id'))
      if (get<any>(`SELECT COUNT(*) c FROM products WHERE ${table === 'categories' ? 'category_id' : 'brand_id'}=?`, id)!.c) throw bad('Cannot delete: products use it')
      run(`DELETE FROM ${table} WHERE id=?`, id); return { ok: true }
    })
  }
})
