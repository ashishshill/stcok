// Public health check: is the database reachable? (Useful to debug the Cloudflare deploy.)
import { getDb, get } from '../utils/db'
export default defineEventHandler((event) => {
  try { getDb(); return { ok: true, users: get<any>('SELECT COUNT(*) c FROM users')?.c } }
  catch (e: any) { setResponseStatus(event, 503); return { ok: false, error: String(e?.message), where: String(e?.stack).split('\n').slice(0, 3).join(' / ') } }
})
