import { createReadStream, existsSync, statSync } from 'node:fs'
import { join, normalize, extname } from 'node:path'
import { UPLOAD_DIR } from '../../utils/db'

const TYPES: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml' }
export default defineEventHandler((event) => {
  const rel = normalize(getRouterParam(event, 'path') || '').replace(/^(\.\.[\/\\])+/, '')
  const file = join(UPLOAD_DIR, rel)
  if (!file.startsWith(UPLOAD_DIR) || !existsSync(file) || !statSync(file).isFile()) throw createError({ statusCode: 404 })
  setHeader(event, 'Content-Type', TYPES[extname(file).toLowerCase()] || 'application/octet-stream')
  setHeader(event, 'Cache-Control', 'private, max-age=86400')
  return sendStream(event, createReadStream(file))
})
