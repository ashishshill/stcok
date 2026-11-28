import { defineApi, body, bad, qs, num, like } from '../../utils/api'
import { all, get, run } from '../../utils/db'
import { hashPassword } from '../../utils/password'
import { MODULES, ROLES, requireAdmin, requireUser } from '../../utils/auth'
import { getSetting, setSetting } from '../../utils/settings'

export default defineApi('/api/staff', r => {
  r.get('/users', (e) => { requireAdmin(e); return all('SELECT id,username,name,role,active,must_change_password,created_at, (SELECT MAX(at) FROM login_history l WHERE l.user_id=users.id AND l.success=1) last_login FROM users ORDER BY id') })
  r.post('/users', async (e) => {
    requireAdmin(e); const b = await body(e)
    const username = String(b.username || '').trim().toLowerCase()
    if (!/^[a-z0-9._-]{3,30}$/.test(username)) throw bad('Username: 3-30 letters/numbers (. _ - allowed)')
    if (String(b.password || '').length < 6) throw bad('Password must be at least 6 characters')
    if (!ROLES.includes(b.role)) throw bad('Invalid role')
    if (get('SELECT 1 FROM users WHERE username=?', username)) throw bad('Username already exists')
    return run('INSERT INTO users(username,name,password_hash,role,must_change_password) VALUES (?,?,?,?,1)', username, String(b.name || username).trim(), hashPassword(b.password), b.role)
  })
  r.put('/users/:id', async (e) => {
    const me = requireAdmin(e); const id = num(getRouterParam(e, 'id')); const b = await body(e)
    const u = get<any>('SELECT * FROM users WHERE id=?', id); if (!u) throw bad('User not found', 404)
    const role = b.role ?? u.role; const active = b.active === undefined ? u.active : (b.active ? 1 : 0)
    if (!ROLES.includes(role)) throw bad('Invalid role')
    if (id === me.id && (role !== 'admin' || !active)) throw bad('You cannot remove your own admin access')
    if (u.role === 'admin' && (role !== 'admin' || !active) && (get<any>("SELECT COUNT(*) c FROM users WHERE role='admin' AND active=1 AND id<>?", id)!.c < 1)) throw bad('At least one active admin is required')
    run('UPDATE users SET name=?, role=?, active=? WHERE id=?', String(b.name ?? u.name).trim(), role, active, id)
    if (b.password) { if (String(b.password).length < 6) throw bad('Password must be at least 6 characters'); run('UPDATE users SET password_hash=?, must_change_password=1 WHERE id=?', hashPassword(b.password), id) }
    if (!active) run('DELETE FROM sessions WHERE user_id=?', id)
    return { ok: true }
  })
  r.get('/permissions', (e) => {
    requireAdmin(e)
    const roles: Record<string, string[]> = { admin: [...MODULES] }
    for (const role of ROLES.filter(x => x !== 'admin')) { try { roles[role] = JSON.parse(getSetting(`perm_${role}`, '[]')) } catch { roles[role] = [] } }
    return { modules: MODULES, roles }
  })
  r.put('/permissions', async (e) => {
    requireAdmin(e); const { role, modules } = await body(e)
    if (!ROLES.includes(role) || role === 'admin') throw bad('Cannot edit this role')
    setSetting(`perm_${role}`, JSON.stringify((modules || []).filter((m: string) => (MODULES as readonly string[]).includes(m) && m !== 'staff' && m !== 'settings' && m !== 'system')))
    return { ok: true }
  })
  const logQuery = (e: any, table: string, cols: string[], dateCol: string) => {
    requireAdmin(e); const q = qs(e); const w: string[] = []; const p: any[] = []
    if (q.q) { w.push('(' + cols.map(c => `${c} LIKE ?`).join(' OR ') + ')'); cols.forEach(() => p.push(like(q.q))) }
    if (q.user) { w.push('username = ?'); p.push(q.user) }
    if (q.from) { w.push(`date(${dateCol},'localtime') >= ?`); p.push(q.from) }
    if (q.to) { w.push(`date(${dateCol},'localtime') <= ?`); p.push(q.to) }
    return all(`SELECT * FROM ${table} ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY id DESC LIMIT ${Math.min(num(q.limit, 300), 2000)}`, ...p)
  }
  r.get('/activity', (e) => logQuery(e, 'activity_logs', ['path', 'summary', 'username'], 'at'))
  r.get('/logins', (e) => logQuery(e, 'login_history', ['username', 'ip'], 'at'))
})
