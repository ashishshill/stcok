import { createRouter, useBase, type H3Event, type Router } from 'h3'
import { requireUser } from './auth'
/**
 * Define an API module. Put it at server/api/<name>/[...slug].ts :
 *   export default defineApi('/api/<name>', r => { r.get('/', e => ...); r.post('/:id', ...) })
 * Handlers may return plain objects. Throw bad('message') for validation errors.
 */
export function defineApi(base: string, setup: (r: Router) => void) {
  const router = createRouter(); setup(router)
  return useBase(base, router.handler)
}
export const bad = (msg: string, code = 400) => createError({ statusCode: code, statusMessage: msg, message: msg })
export const notFound = (what = 'Record') => bad(`${what} not found`, 404)
export const uid = (e: H3Event) => requireUser(e).id
export const num = (v: any, d = 0) => { const n = Number(v); return Number.isFinite(n) ? n : d }
export const str = (v: any) => (v === undefined || v === null ? null : String(v).trim() || null)
export const body = async <T = any>(e: H3Event) => ((await readBody(e)) || {}) as T
export const qs = (e: H3Event) => getQuery(e) as Record<string, string>
/** Standard list filter helper: returns {where, params} for date range on column `col` from ?from=&to= */
export function dateRange(q: Record<string, string>, col = 'date') {
  const w: string[] = []; const p: any[] = []
  if (q.from) { w.push(`${col} >= ?`); p.push(q.from) }
  if (q.to) { w.push(`${col} <= ?`); p.push(q.to) }
  return { w, p }
}
export const like = (q?: string) => `%${(q || '').trim()}%`
