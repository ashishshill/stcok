// TEMPORARY diagnostics for the Cloudflare deploy. Remove once login works.
import { IS_CF, getDb } from '../utils/db'
import { hashPassword } from '../utils/password'
export default defineEventHandler(() => {
  const out: any = { IS_CF, ua: typeof navigator !== 'undefined' ? (navigator as any).userAgent : null, do: !!(globalThis as any).__veloraDO }
  const step = (n: string, f: () => any) => { try { out[n] = f() ?? 'ok' } catch (e: any) { out[n] = 'ERR ' + e?.message + ' | ' + String(e?.stack).split('\n').slice(0, 3).join(' / ') } }
  step('scrypt', () => hashPassword('x').length)
  step('db', () => { getDb(); return 'ok' })
  return out
})
