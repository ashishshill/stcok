import { writeFileSync } from 'node:fs'
import { join, extname } from 'node:path'
import { randomBytes } from 'node:crypto'
import { UPLOAD_DIR } from '../../utils/db'
import { bad } from '../../utils/api'

// Upload an image (multipart field "file"). Returns { url }. Used for product images and business logo.
export default defineEventHandler(async (event) => {
  const parts = await readMultipartFormData(event)
  const f = parts?.find(p => p.name === 'file' && p.filename)
  if (!f) throw bad('No file')
  const ext = extname(f.filename || '').toLowerCase()
  if (!['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg'].includes(ext)) throw bad('Only images are allowed')
  if (f.data.length > 8 * 1024 * 1024) throw bad('Image is larger than 8 MB')
  const name = `${Date.now()}-${randomBytes(4).toString('hex')}${ext}`
  writeFileSync(join(UPLOAD_DIR, name), f.data)
  return { url: `/uploads/${name}` }
})
