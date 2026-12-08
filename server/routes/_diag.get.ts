// TEMPORARY diagnostics for the Cloudflare deploy. Remove once everything works.
import { all, get } from '../utils/db'
import { allSettings } from '../utils/settings'
export default defineEventHandler(() => {
  const out: any = {}
  const step = (n: string, f: () => any) => { try { out[n] = f() ?? 'ok' } catch (e: any) { out[n] = 'ERR ' + e?.message + ' | ' + String(e?.stack).split('\n').slice(0, 4).join(' / ') } }
  step('get', () => get<any>('SELECT COUNT(*) c FROM users'))
  step('all0', () => all<any>('SELECT key,value FROM settings').length)
  step('all1', () => all<any>('SELECT * FROM error_logs ORDER BY id DESC LIMIT 5'))
  step('settings', () => Object.keys(allSettings()).length)
  return out
})
