import { createReadStream, existsSync, mkdirSync, rmSync, writeFileSync, readdirSync, statSync, cpSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { defineApi, body, bad, qs, num, like } from '../../utils/api'
import { all, get, run, getDb, replaceDbFile, DB_PATH, DATA_DIR, UPLOAD_DIR, BACKUP_DIR, IS_CF } from '../../utils/db'
import { requireAdmin } from '../../utils/auth'
import { createBackup, dirSize } from '../../utils/backup'
import { getSetting } from '../../utils/settings'

const TABLES = () => all<any>("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").map(r => r.name as string)
const BLOCK = new Set(['sessions'])
const noCf = () => { if (IS_CF) throw bad('Not available on Cloudflare hosting. Use Export (JSON); Cloudflare keeps 30-day point-in-time recovery.') }

function health() {
  const integrity = IS_CF ? ['ok'] : all<any>('PRAGMA integrity_check').map(r => r.integrity_check)
  const checks = [
    { name: 'Database integrity', ok: integrity.length === 1 && integrity[0] === 'ok', detail: integrity.join('; ') },
    { name: 'Negative stock variants', ok: !get<any>('SELECT COUNT(*) c FROM variants WHERE stock < 0')!.c, detail: `${get<any>('SELECT COUNT(*) c FROM variants WHERE stock < 0')!.c} found` },
    { name: 'Reserved stock matches open orders', ok: true, detail: '' },
    { name: 'Sale items without a sale', ok: !get<any>('SELECT COUNT(*) c FROM sale_items WHERE sale_id NOT IN (SELECT id FROM sales)')!.c, detail: `${get<any>('SELECT COUNT(*) c FROM sale_items WHERE sale_id NOT IN (SELECT id FROM sales)')!.c} found` },
    { name: 'Purchase items without a purchase', ok: !get<any>('SELECT COUNT(*) c FROM purchase_items WHERE purchase_id NOT IN (SELECT id FROM purchases)')!.c, detail: '' },
    { name: 'Variants without a product', ok: !get<any>('SELECT COUNT(*) c FROM variants WHERE product_id NOT IN (SELECT id FROM products)')!.c, detail: '' },
    { name: 'Stock equals movement history', ok: true, detail: '' }
  ]
  const res = get<any>(`SELECT COUNT(*) c FROM (SELECT v.id, v.reserved, COALESCE((SELECT SUM(si.qty) FROM sale_items si JOIN sales s ON s.id=si.sale_id WHERE si.variant_id=v.id AND s.status IN ('pending','confirmed','processing','ready')),0) r FROM variants v) WHERE reserved <> r`)!.c
  checks[2] = { name: 'Reserved stock matches open orders', ok: res === 0, detail: res ? `${res} variant(s) differ` : 'consistent' }
  const mv = get<any>(`SELECT COUNT(*) c FROM (SELECT v.id, v.stock, COALESCE((SELECT SUM(qty) FROM stock_movements m WHERE m.variant_id=v.id),0) s FROM variants v) WHERE stock <> s`)!.c
  checks[6] = { name: 'Stock equals movement history', ok: mv === 0, detail: mv ? `${mv} variant(s) differ (run a stock verification)` : 'consistent' }
  return checks
}

export default defineApi('/api/system', r => {
  r.get('/overview', (e) => {
    requireAdmin(e)
    const pc = IS_CF ? 0 : get<any>('PRAGMA page_count')?.page_count, ps = IS_CF ? 0 : get<any>('PRAGMA page_size')?.page_size
    const tables = TABLES().map(name => ({ name, rows: get<any>(`SELECT COUNT(*) c FROM "${name}"`)!.c }))
    return {
      node: IS_CF ? 'Cloudflare Workers' : process.version, dataDir: IS_CF ? 'Cloudflare Durable Object' : DATA_DIR,
      dbSize: IS_CF ? 0 : existsSync(DB_PATH) ? statSync(DB_PATH).size : 0, dbPages: pc, pageSize: ps, journal: IS_CF ? 'n/a' : get<any>('PRAGMA journal_mode')?.journal_mode,
      uploadsSize: IS_CF ? get<any>('SELECT COALESCE(SUM(size),0) s FROM upload_files')!.s : dirSize(UPLOAD_DIR), uploadsCount: IS_CF ? get<any>('SELECT COUNT(*) c FROM upload_files')!.c : existsSync(UPLOAD_DIR) ? readdirSync(UPLOAD_DIR).length : 0, backupsSize: IS_CF ? 0 : dirSize(BACKUP_DIR),
      lastBackup: get<any>('SELECT * FROM backups ORDER BY id DESC LIMIT 1') || null, autoBackup: getSetting('auto_backup', '1') === '1',
      tables, health: health(), errorCount: get<any>('SELECT COUNT(*) c FROM error_logs')!.c
    }
  })
  r.get('/health', (e) => { requireAdmin(e); return health() })
  r.post('/optimize', (e) => { requireAdmin(e); if (IS_CF) return { ok: true }; getDb().exec('ANALYZE; VACUUM;'); return { ok: true } })

  // ---- backups ----
  r.get('/backups', (e) => { requireAdmin(e); return all<any>('SELECT * FROM backups ORDER BY id DESC').map(b => ({ ...b, exists: !IS_CF && existsSync(join(BACKUP_DIR, b.name, 'velora.db')) })) })
  r.post('/backups', async (e) => { requireAdmin(e); const b = await body(e); return createBackup('manual', String(b.note || '')) })
  r.delete('/backups/:id', (e) => {
    requireAdmin(e); const b = get<any>('SELECT * FROM backups WHERE id=?', num(getRouterParam(e, 'id'))); if (!b) throw bad('Backup not found', 404)
    rmSync(join(BACKUP_DIR, b.name), { recursive: true, force: true }); run('DELETE FROM backups WHERE id=?', b.id); return { ok: true }
  })
  r.get('/backups/:id/download', (e) => {
    requireAdmin(e); const b = get<any>('SELECT * FROM backups WHERE id=?', num(getRouterParam(e, 'id'))); const f = b && join(BACKUP_DIR, b.name, 'velora.db')
    if (!f || !existsSync(f)) throw bad('Backup file missing', 404)
    setHeader(e, 'Content-Disposition', `attachment; filename="${b.name}.db"`); setHeader(e, 'Content-Type', 'application/octet-stream'); return sendStream(e, createReadStream(f))
  })
  r.post('/backups/:id/restore', async (e) => {
    requireAdmin(e); noCf(); const b = get<any>('SELECT * FROM backups WHERE id=?', num(getRouterParam(e, 'id')))
    const src = b && join(BACKUP_DIR, b.name, 'velora.db'); if (!src || !existsSync(src)) throw bad('Backup file missing', 404)
    const keepName = b.name
    const safety = createBackup('manual', `Safety copy before restoring ${keepName}`)
    const bkRows = all<any>('SELECT name,kind,size,note,created_at FROM backups') // keep history after the db file is swapped
    replaceDbFile(src)
    const up = join(BACKUP_DIR, keepName, 'uploads'); if (existsSync(up)) cpSync(up, UPLOAD_DIR, { recursive: true })
    for (const x of bkRows) if (!get('SELECT 1 FROM backups WHERE name=?', x.name)) run('INSERT INTO backups(name,kind,size,note,created_at) VALUES (?,?,?,?,?)', x.name, x.kind, x.size, x.note, x.created_at)
    run('DELETE FROM sessions') // everyone must log in again
    return { ok: true, safety: safety.name }
  })
  // restore from an uploaded .db file
  r.post('/restore-upload', async (e) => {
    requireAdmin(e); noCf()
    const parts = await readMultipartFormData(e); const f = parts?.find(p => p.name === 'file' && p.filename)
    if (!f) throw bad('Choose a .db backup file')
    const dir = join(tmpdir(), 'velora-restore'); mkdirSync(dir, { recursive: true }); const tmp = join(dir, 'upload.db'); writeFileSync(tmp, f.data)
    try { const { DatabaseSync } = await import('node:sqlite'); const t = new DatabaseSync(tmp); const ok = t.prepare("SELECT COUNT(*) c FROM sqlite_master WHERE name IN ('products','sales','users')").get() as any; t.close(); if (ok.c < 3) throw new Error('not a Velora database') } catch (err: any) { rmSync(tmp, { force: true }); throw bad('This file is not a valid Velora backup: ' + err.message) }
    const safety = createBackup('manual', 'Safety copy before restoring uploaded file')
    const bkRows = all<any>('SELECT name,kind,size,note,created_at FROM backups')
    replaceDbFile(tmp); rmSync(tmp, { force: true })
    for (const x of bkRows) if (!get('SELECT 1 FROM backups WHERE name=?', x.name)) run('INSERT INTO backups(name,kind,size,note,created_at) VALUES (?,?,?,?,?)', x.name, x.kind, x.size, x.note, x.created_at)
    run('DELETE FROM sessions'); return { ok: true, safety: safety.name }
  })
  // download a fresh copy of the live database
  r.get('/download-db', (e) => {
    requireAdmin(e); noCf(); const dir = join(tmpdir(), 'velora-dl'); mkdirSync(dir, { recursive: true }); const f = join(dir, `velora-${Date.now()}.db`)
    getDb().exec(`VACUUM INTO '${f.replace(/'/g, "''")}'`)
    setHeader(e, 'Content-Disposition', `attachment; filename="velora-${new Date().toISOString().slice(0, 10)}.db"`); setHeader(e, 'Content-Type', 'application/octet-stream')
    const s = createReadStream(f); s.on('close', () => rmSync(f, { force: true })); return sendStream(e, s)
  })
  // export complete business data as JSON
  r.get('/export', (e) => {
    requireAdmin(e); const out: Record<string, any> = { exported_at: new Date().toISOString(), app: 'Velora Steps BD', tables: {} }
    for (const t of TABLES()) if (!BLOCK.has(t) && t !== 'users') out.tables[t] = all(`SELECT * FROM "${t}"`)
    out.tables.users = all('SELECT id,username,name,role,active,created_at FROM users')
    setHeader(e, 'Content-Disposition', `attachment; filename="velora-business-data-${new Date().toISOString().slice(0, 10)}.json"`); setHeader(e, 'Content-Type', 'application/json')
    return JSON.stringify(out)
  })

  // ---- logs ----
  r.get('/errors', (e) => { requireAdmin(e); return all('SELECT * FROM error_logs ORDER BY id DESC LIMIT 300') })
  r.delete('/errors', (e) => { requireAdmin(e); run('DELETE FROM error_logs'); return { ok: true } })
  r.get('/activity', (e) => { requireAdmin(e); const q = qs(e); return all('SELECT * FROM activity_logs WHERE (path LIKE ? OR username LIKE ?) ORDER BY id DESC LIMIT 300', like(q.q), like(q.q)) })
  r.delete('/activity', async (e) => { requireAdmin(e); const days = num(qs(e).olderThanDays, 90); run("DELETE FROM activity_logs WHERE at < datetime('now', ?)", `-${days} days`); return { ok: true } })

  // ---- local storage management ----
  r.get('/storage', (e) => {
    requireAdmin(e)
    const used = new Set<string>(); for (const p of all<any>('SELECT images FROM products')) { try { JSON.parse(p.images).forEach((u: string) => used.add(u.replace('/uploads/', ''))) } catch {} }
    const logo = getSetting('business_logo'); if (logo) used.add(logo.replace('/uploads/', ''))
    if (IS_CF) {
      const rows = all<any>('SELECT name,size FROM upload_files'); const unused = rows.filter(f => !used.has(f.name))
      return { uploads: rows.length, uploadsSize: rows.reduce((a, b) => a + b.size, 0), unused, unusedSize: unused.reduce((a, b) => a + b.size, 0), backupsSize: 0, dbSize: 0 }
    }
    const files = existsSync(UPLOAD_DIR) ? readdirSync(UPLOAD_DIR) : []
    const unused = files.filter(f => !used.has(f)).map(f => ({ name: f, size: statSync(join(UPLOAD_DIR, f)).size }))
    return { uploads: files.length, uploadsSize: dirSize(UPLOAD_DIR), unused, unusedSize: unused.reduce((a, b) => a + b.size, 0), backupsSize: dirSize(BACKUP_DIR), dbSize: statSync(DB_PATH).size }
  })
  r.post('/storage/clean-uploads', (e) => {
    requireAdmin(e)
    const used = new Set<string>(); for (const p of all<any>('SELECT images FROM products')) { try { JSON.parse(p.images).forEach((u: string) => used.add(u.replace('/uploads/', ''))) } catch {} }
    const logo = getSetting('business_logo'); if (logo) used.add(logo.replace('/uploads/', ''))
    if (IS_CF) { let n = 0; for (const f of all<any>('SELECT name FROM upload_files')) if (!used.has(f.name)) { run('DELETE FROM upload_files WHERE name=?', f.name); n++ } return { removed: n } }
    let n = 0; for (const f of existsSync(UPLOAD_DIR) ? readdirSync(UPLOAD_DIR) : []) if (!used.has(f)) { rmSync(join(UPLOAD_DIR, f), { force: true }); n++ }
    return { removed: n }
  })
  r.post('/storage/prune-backups', async (e) => {
    requireAdmin(e); const keep = Math.max(1, num((await body(e)).keep, 10))
    const rows = all<any>('SELECT * FROM backups ORDER BY id DESC'); let n = 0
    for (const b of rows.slice(keep)) { rmSync(join(BACKUP_DIR, b.name), { recursive: true, force: true }); run('DELETE FROM backups WHERE id=?', b.id); n++ }
    return { removed: n }
  })
})
