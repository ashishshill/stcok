import { writeFileSync } from 'node:fs'
import { join, extname } from 'node:path'
import { randomBytes } from 'node:crypto'
import { UPLOAD_DIR, IS_CF, run } from '../../utils/db'
import { bad } from '../../utils/api'

// Upload an image (multipart field "file"). Returns { url }. Used for product images and business logo.
export default defineEventHandler(async (event) => {
  const parts = await readMultipartFormData(event)
  const f = parts?.find(p => p.name === 'file' && p.filename)
  if (!f) throw bad('No file')
  const ext = extname(f.filename || '').toLowerCase()
  if (!['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg'].includes(ext)) throw bad('Only images are allowed')
  // On Cloudflare images live in a database row (2 MB row limit); locally they are files.
  const max = IS_CF ? 1.9 * 1024 * 1024 : 8 * 1024 * 1024
  if (f.data.length > max) throw bad(`Image is larger than ${IS_CF ? '1.9' : '8'} MB`)
  const name = `${Date.now()}-${randomBytes(4).toString('hex')}${ext}`
  if (IS_CF) run('INSERT INTO upload_files(name,size,data) VALUES (?,?,?)', name, f.data.length, new Uint8Array(f.data))
  else writeFileSync(join(UPLOAD_DIR, name), f.data)
  return { url: `/uploads/${name}` }
})
