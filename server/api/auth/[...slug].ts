import { defineApi, body, bad } from '../../utils/api'
import { get, run } from '../../utils/db'
import { verifyPassword, hashPassword } from '../../utils/password'
import { createSession, destroySession, requireUser } from '../../utils/auth'

export default defineApi('/api/auth', r => {
  r.post('/login', async (e) => {
    const { username, password } = await body(e)
    const ip = getRequestIP(e) || ''; const ua = getHeader(e, 'user-agent') || ''
    const u = get<any>('SELECT * FROM users WHERE username=? AND active=1', String(username || '').trim())
    const ok = !!u && verifyPassword(String(password || ''), u.password_hash)
    run('INSERT INTO login_history(user_id,username,success,ip,user_agent) VALUES (?,?,?,?,?)', u?.id ?? null, String(username || ''), ok ? 1 : 0, ip, ua)
    if (!ok) throw bad('Wrong username or password', 401)
    createSession(e, u.id)
    return { ok: true }
  })
  r.post('/logout', (e) => { destroySession(e); return { ok: true } })
  r.post('/password', async (e) => {
    const u = requireUser(e); const { current, next } = await body(e)
    const row = get<any>('SELECT password_hash FROM users WHERE id=?', u.id)
    if (!verifyPassword(String(current || ''), row.password_hash)) throw bad('Current password is wrong')
    if (String(next || '').length < 6) throw bad('New password must be at least 6 characters')
    run('UPDATE users SET password_hash=?, must_change_password=0 WHERE id=?', hashPassword(next), u.id)
    return { ok: true }
  })
})
