import { getDb, IS_CF } from '../utils/db'
import { logError } from '../utils/log'
import { startAutoBackup } from '../utils/backup'

export default defineNitroPlugin((nitro) => {
  if (IS_CF) {
    // Cloudflare: the app runs inside a Durable Object; its SQLite storage is our database.
    ;(nitro.hooks as any).hook('cloudflare:durable:init', (_do: any, { state }: any) => { (globalThis as any).__veloraDO = state })
  } else {
    getDb() // creates tables + seeds on first start
    startAutoBackup()
  }
  nitro.hooks.hook('error', (err: any, ctx: any) => {
    const code = err?.statusCode
    if (code && code < 500) return
    logError(err?.message || String(err), err?.stack, ctx?.event?.path)
  })
})
