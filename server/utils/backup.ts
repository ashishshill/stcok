import { mkdirSync, cpSync, existsSync, readdirSync, statSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { all, get, run, getDb, BACKUP_DIR, UPLOAD_DIR, IS_CF } from './db'
import { getSetting } from './settings'
import { logError } from './log'

export function dirSize(dir: string): number {
  if (!existsSync(dir)) return 0
  let t = 0
  for (const f of readdirSync(dir, { withFileTypes: true })) { const p = join(dir, f.name); t += f.isDirectory() ? dirSize(p) : statSync(p).size }
  return t
}
/** Creates data/backups/<name>/velora.db (+ uploads/ copy). Safe while the app is running. */
export function createBackup(kind: 'auto' | 'manual', note = '') {
  if (IS_CF) throw Object.assign(new Error('File backups are not available on Cloudflare. Use Export (JSON) or Cloudflare point-in-time recovery.'), { statusCode: 400 })
  const d = new Date(); const p = (n: number) => String(n).padStart(2, '0')
  const base = `${kind}-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`
  let name = base; for (let i = 2; existsSync(join(BACKUP_DIR, name)); i++) name = `${base}-${i}`
  const dir = join(BACKUP_DIR, name); mkdirSync(dir, { recursive: true })
  const dbFile = join(dir, 'velora.db').replace(/'/g, "''")
  getDb().exec(`VACUUM INTO '${dbFile}'`)
  if (existsSync(UPLOAD_DIR)) cpSync(UPLOAD_DIR, join(dir, 'uploads'), { recursive: true })
  const size = dirSize(dir)
  run('INSERT INTO backups(name,kind,size,note) VALUES (?,?,?,?)', name, kind, size, note)
  pruneBackups()
  return { name, size }
}
export function pruneBackups() {
  const keep = Math.max(3, Number(getSetting('backup_keep', '30')))
  const rows = all<any>('SELECT id,name FROM backups ORDER BY id DESC')
  for (const r of rows.slice(keep)) { try { rmSync(join(BACKUP_DIR, r.name), { recursive: true, force: true }) } catch {} run('DELETE FROM backups WHERE id=?', r.id) }
}
let timer: any
export function startAutoBackup() {
  const check = () => {
    try {
      if (getSetting('auto_backup', '1') !== '1') return
      const hours = Math.max(1, Number(getSetting('auto_backup_hours', '24')))
      const last = get<any>("SELECT created_at FROM backups WHERE kind='auto' ORDER BY id DESC LIMIT 1")
      const lastMs = last ? new Date(last.created_at.replace(' ', 'T') + 'Z').getTime() : 0
      if (Date.now() - lastMs >= hours * 3600e3) createBackup('auto', 'Automatic backup')
    } catch (e: any) { logError('Auto backup failed: ' + e.message, e.stack) }
  }
  setTimeout(check, 5000)
  timer = setInterval(check, 30 * 60e3)
  timer.unref?.()
}
