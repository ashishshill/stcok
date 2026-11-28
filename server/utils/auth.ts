import { randomBytes } from 'node:crypto'
import type { H3Event } from 'h3'
import { get, run, all } from './db'
import { getSetting } from './settings'

export const MODULES = ['dashboard', 'products', 'inventory', 'purchases', 'suppliers', 'sales', 'orders', 'customers', 'expenses', 'returns', 'finance', 'reports', 'marketing', 'staff', 'settings', 'system'] as const
export const ROLES = ['admin', 'sales', 'inventory'] as const
const COOKIE = 'vs_session'

export type SessionUser = { id: number; username: string; name: string; role: string; must_change_password: number; perms: string[] }

export function permsFor(role: string): string[] {
  if (role === 'admin') return [...MODULES]
  try { return JSON.parse(getSetting(`perm_${role}`, '[]')) } catch { return [] }
}

export function createSession(event: H3Event, userId: number) {
  const token = randomBytes(32).toString('hex')
  const expires = new Date(Date.now() + 30 * 864e5).toISOString()
  run('INSERT INTO sessions(token,user_id,expires_at) VALUES (?,?,?)', token, userId, expires)
  run("DELETE FROM sessions WHERE expires_at < ?", new Date().toISOString())
  setCookie(event, COOKIE, token, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 30 * 86400 })
}
export function destroySession(event: H3Event) {
  const t = getCookie(event, COOKIE)
  if (t) run('DELETE FROM sessions WHERE token=?', t)
  deleteCookie(event, COOKIE, { path: '/' })
}
export function currentUser(event: H3Event): SessionUser | null {
  if (event.context.user !== undefined) return event.context.user
  const t = getCookie(event, COOKIE)
  let user: SessionUser | null = null
  if (t) {
    const r = get<any>(`SELECT u.id,u.username,u.name,u.role,u.must_change_password FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires_at>? AND u.active=1`, t, new Date().toISOString())
    if (r) user = { ...r, perms: permsFor(r.role) }
  }
  event.context.user = user
  return user
}
export function requireUser(event: H3Event): SessionUser {
  const u = currentUser(event)
  if (!u) throw createError({ statusCode: 401, statusMessage: 'Not logged in' })
  return u
}
export function requireAdmin(event: H3Event) {
  const u = requireUser(event)
  if (u.role !== 'admin') throw createError({ statusCode: 403, statusMessage: 'Admin only' })
  return u
}
