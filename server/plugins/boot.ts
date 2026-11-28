import { getDb } from '../utils/db'
import { logError } from '../utils/log'
import { startAutoBackup } from '../utils/backup'

export default defineNitroPlugin((nitro) => {
  getDb() // creates tables + seeds on first start
  startAutoBackup()
  nitro.hooks.hook('error', (err: any, ctx: any) => {
    const code = err?.statusCode
    if (code && code < 500) return
    logError(err?.message || String(err), err?.stack, ctx?.event?.path)
  })
})
