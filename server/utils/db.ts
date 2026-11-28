import { DatabaseSync } from 'node:sqlite'
import { mkdirSync, existsSync, copyFileSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { SCHEMA } from './schema'
import { seed } from './seed'

export const DATA_DIR = resolve(process.env.VELORA_DATA_DIR || join(process.cwd(), 'data'))
export const DB_PATH = join(DATA_DIR, 'velora.db')
export const UPLOAD_DIR = join(DATA_DIR, 'uploads')
export const BACKUP_DIR = join(DATA_DIR, 'backups')

let _db: DatabaseSync | null = null

export function openDb(): DatabaseSync {
  mkdirSync(DATA_DIR, { recursive: true }); mkdirSync(UPLOAD_DIR, { recursive: true }); mkdirSync(BACKUP_DIR, { recursive: true })
  const db = new DatabaseSync(DB_PATH)
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = OFF; PRAGMA busy_timeout = 5000; PRAGMA synchronous = NORMAL;')
  db.exec(SCHEMA)
  seed(db)
  return db
}
export function getDb(): DatabaseSync { return (_db ||= openDb()) }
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
  const db = getDb()
  if (depth > 0) return fn()
  db.exec('BEGIN IMMEDIATE'); depth++
  try { const r = fn(); db.exec('COMMIT'); return r }
  catch (e) { try { db.exec('ROLLBACK') } catch {} throw e }
  finally { depth-- }
}

export const today = () => localDate()
export function localDate(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}
