import { DatabaseSync } from 'node:sqlite'
import { mkdirSync, existsSync, copyFileSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { SCHEMA } from './schema'
import { seed } from './seed'

export const DATA_DIR = resolve(process.env.VELORA_DATA_DIR || join(process.cwd(), 'data'))
export const DB_PATH = join(DATA_DIR, 'velora.db')
export const UPLOAD_DIR = join(DATA_DIR, 'uploads')
export const BACKUP_DIR = join(DATA_DIR, 'backups')

/** True when running inside a Cloudflare Worker (Durable Object SQLite instead of a local file). */
export const IS_CF = typeof navigator !== 'undefined' && (navigator as any).userAgent === 'Cloudflare-Workers'
const TZ_HOURS = Number(process.env.VELORA_TZ_OFFSET ?? 6) // Asia/Dhaka; Workers run in UTC

/** Minimal node:sqlite-compatible wrapper over a Durable Object's synchronous SQL storage. */
class CfDb {
  constructor(public state: any) {}
  private sql(q: string) { return q.replace(/'localtime'/g, `'${TZ_HOURS >= 0 ? '+' : ''}${TZ_HOURS} hours'`) }
  private q(sql: string, p: any[]) { return (this.state.storage.sql.exec(this.sql(sql), ...p) as any).toArray() as any[] }
  exec(sql: string) { this.state.storage.sql.exec(this.sql(sql)).toArray() }
  prepare(sql: string) {
    return {
      all: (...p: any[]) => this.q(sql, p),
      get: (...p: any[]) => this.q(sql, p)[0],
      run: (...p: any[]) => {
        this.q(sql, p)
        const m = this.q('SELECT changes() c, last_insert_rowid() r', [])[0]
        return { changes: m.c, lastInsertRowid: m.r }
      }
    }
  }
  transaction<T>(fn: () => T): T { return this.state.storage.transactionSync(fn) }
  close() {}
}

let _db: any = null

export function openDb(): DatabaseSync {
  if (IS_CF) {
    const state = (globalThis as any).__veloraDO
    if (!state) throw new Error('Durable Object state not ready')
    const db = new CfDb(state) as any
    db.exec(SCHEMA)
    seed(db)
    return db
  }
  mkdirSync(DATA_DIR, { recursive: true }); mkdirSync(UPLOAD_DIR, { recursive: true }); mkdirSync(BACKUP_DIR, { recursive: true })
  const db = new DatabaseSync(DB_PATH)
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = OFF; PRAGMA busy_timeout = 5000; PRAGMA synchronous = NORMAL;')
  db.exec(SCHEMA)
  seed(db)
  return db
}
export function getDb(): DatabaseSync {
  // Cloudflare: a restarted Durable Object has new storage; never reuse a handle from an older instance.
  if (IS_CF && _db && _db.state !== (globalThis as any).__veloraDO) _db = null
  return (_db ||= openDb())
}
export function closeDb() { if (_db) { try { _db.close() } catch {} _db = null } }

/** Replace the live database with another db file (used by restore). */
export function replaceDbFile(src: string) {
  closeDb()
  for (const ext of ['-wal', '-shm']) { try { rmSync(DB_PATH + ext) } catch {} }
  copyFileSync(src, DB_PATH)
  getDb()
}

type P = any[]
const clean = (p: P) => p.map(v => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v))
export const all = <T = any>(sql: string, ...p: P): T[] => getDb().prepare(sql).all(...clean(p)) as T[]
export const get = <T = any>(sql: string, ...p: P): T | undefined => getDb().prepare(sql).get(...clean(p)) as T | undefined
export const run = (sql: string, ...p: P) => { const r = getDb().prepare(sql).run(...clean(p)); return { changes: Number(r.changes), id: Number(r.lastInsertRowid) } }

/** Run fn inside a transaction (nesting-safe). Throws roll back. */
let depth = 0
export function tx<T>(fn: () => T): T {
  const db = getDb() as any
  if (depth > 0) return fn()
  if (IS_CF) { depth++; try { return db.transaction(fn) } finally { depth-- } }
  db.exec('BEGIN IMMEDIATE'); depth++
  try { const r = fn(); db.exec('COMMIT'); return r }
  catch (e) { try { db.exec('ROLLBACK') } catch {} throw e }
  finally { depth-- }
}

export const today = () => localDate()
export function localDate(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0')
  if (IS_CF) { d = new Date(d.getTime() + TZ_HOURS * 3600e3); return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}` }
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}
