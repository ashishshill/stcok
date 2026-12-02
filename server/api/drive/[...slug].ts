import { extname } from 'node:path'
import { defineApi, bad, notFound, num } from '../../utils/api'
import { all, get, run } from '../../utils/db'
import { requireAdmin } from '../../utils/auth'
import { authUrl, saveAuthCode, driveConfigured, driveConnected, driveEnv, uploadToDrive, deleteFromDrive } from '../../utils/drive'

const IMG = ['.png', '.jpg', '.jpeg', '.webp', '.gif']
const VID = ['.mp4', '.mov', '.webm', '.m4v', '.avi', '.mkv']
const MAX_IMG = 10 * 1024 * 1024, MAX_VID = 200 * 1024 * 1024
const MIME: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.m4v': 'video/mp4', '.avi': 'video/x-msvideo', '.mkv': 'video/x-matroska' }
const redirect = (e: any) => process.env.GOOGLE_REDIRECT_URI || `${getRequestURL(e).origin}/api/drive/callback`
const view = (m: any) => ({ ...m, thumb: `https://drive.google.com/thumbnail?id=${m.drive_id}&sz=w600`, preview: `https://drive.google.com/file/d/${m.drive_id}/preview`, download: `https://drive.google.com/uc?export=download&id=${m.drive_id}`, open: `https://drive.google.com/file/d/${m.drive_id}/view` })

export default defineApi('/api/drive', r => {
  r.get('/status', () => ({ configured: driveConfigured(), connected: driveConnected(), folder: driveEnv().folderId }))
  r.get('/connect', (e) => { requireAdmin(e); if (!driveConfigured()) throw bad('Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and GOOGLE_DRIVE_FOLDER_ID in .env first'); return sendRedirect(e, authUrl(redirect(e))) })
  r.get('/callback', async (e) => {
    requireAdmin(e); const { code, error } = getQuery(e) as any
    if (error || !code) throw bad('Google sign-in was cancelled: ' + (error || 'no code'))
    await saveAuthCode(String(code), redirect(e))
    return sendRedirect(e, '/products')
  })
  r.get('/media/:productId', (e) => all('SELECT * FROM product_media WHERE product_id=? ORDER BY sort, id', num(getRouterParam(e, 'productId'))).map(view))
  r.post('/upload/:productId', async (e) => {
    const pid = num(getRouterParam(e, 'productId'))
    if (!get('SELECT 1 x FROM products WHERE id=?', pid)) throw notFound('Product')
    if (!driveConfigured() || !driveConnected()) throw bad('Google Drive is not connected yet')
    const parts = (await readMultipartFormData(e))?.filter(p => p.name === 'file' && p.filename) || []
    if (!parts.length) throw bad('No files')
    const out: any[] = []; const errors: string[] = []
    for (const f of parts) {
      const ext = extname(f.filename || '').toLowerCase(); const kind = IMG.includes(ext) ? 'image' : VID.includes(ext) ? 'video' : null
      if (!kind) { errors.push(`${f.filename}: only images and videos are allowed`); continue }
      if (f.data.length > (kind === 'image' ? MAX_IMG : MAX_VID)) { errors.push(`${f.filename}: too large (max ${kind === 'image' ? '10' : '200'} MB)`); continue }
      try {
        const id = await uploadToDrive(f.filename!, MIME[ext], f.data)
        const sort = get<any>('SELECT COALESCE(MAX(sort),0)+1 n FROM product_media WHERE product_id=?', pid)!.n
        const row = run('INSERT INTO product_media(product_id,drive_id,kind,name,mime,size,sort) VALUES (?,?,?,?,?,?,?)', pid, id, kind, f.filename, MIME[ext], f.data.length, sort)
        out.push(view(get('SELECT * FROM product_media WHERE id=?', row.id)))
      } catch (err: any) { errors.push(`${f.filename}: ${err?.statusMessage || err?.message}`) }
    }
    return { media: out, errors }
  })
  r.delete('/media/:id', async (e) => {
    const m = get<any>('SELECT * FROM product_media WHERE id=?', num(getRouterParam(e, 'id'))); if (!m) throw notFound('File')
    await deleteFromDrive(m.drive_id); run('DELETE FROM product_media WHERE id=?', m.id)
    return { ok: true }
  })
})
