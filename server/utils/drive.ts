import { get, run } from './db'
import { bad } from './api'

// Google Drive via plain REST + OAuth (no extra npm packages).
// Env: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_DRIVE_FOLDER_ID, optional GOOGLE_REDIRECT_URI
export const driveEnv = () => ({
  clientId: process.env.GOOGLE_CLIENT_ID || '',
  clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
  folderId: process.env.GOOGLE_DRIVE_FOLDER_ID || ''
})
export const driveConfigured = () => { const e = driveEnv(); return !!(e.clientId && e.clientSecret && e.folderId) }
export const driveConnected = () => !!get('SELECT 1 x FROM drive_auth WHERE id=1')
const SCOPE = 'https://www.googleapis.com/auth/drive'

export function authUrl(redirect: string) {
  const e = driveEnv()
  const q = new URLSearchParams({ client_id: e.clientId, redirect_uri: redirect, response_type: 'code', scope: SCOPE, access_type: 'offline', prompt: 'consent' })
  return 'https://accounts.google.com/o/oauth2/v2/auth?' + q
}
async function tokenReq(params: Record<string, string>) {
  const e = driveEnv()
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: e.clientId, client_secret: e.clientSecret, ...params }) })
  const j: any = await r.json().catch(() => ({}))
  if (!r.ok) throw bad('Google auth failed: ' + (j.error_description || j.error || r.status), 502)
  return j
}
export async function saveAuthCode(code: string, redirect: string) {
  const j = await tokenReq({ code, redirect_uri: redirect, grant_type: 'authorization_code' })
  if (!j.refresh_token) throw bad('Google did not return a refresh token. Remove the app at myaccount.google.com/permissions and connect again.')
  run('INSERT INTO drive_auth(id,refresh_token) VALUES (1,?) ON CONFLICT(id) DO UPDATE SET refresh_token=excluded.refresh_token', j.refresh_token)
}
let cached: { token: string; exp: number } | null = null
export async function accessToken(): Promise<string> {
  if (cached && cached.exp > Date.now() + 60e3) return cached.token
  const row = get<any>('SELECT refresh_token FROM drive_auth WHERE id=1')
  if (!row) throw bad('Google Drive is not connected. An admin must connect it first.')
  const j = await tokenReq({ refresh_token: row.refresh_token, grant_type: 'refresh_token' })
  cached = { token: j.access_token, exp: Date.now() + j.expires_in * 1000 }
  return cached.token
}
async function g(url: string, init: any = {}) {
  const r = await fetch(url, { ...init, headers: { Authorization: 'Bearer ' + await accessToken(), ...(init.headers || {}) } })
  if (!r.ok) { const t = await r.text().catch(() => ''); throw bad(`Google Drive error ${r.status}: ${t.slice(0, 200)}`, 502) }
  return r
}
/** Upload a file into the configured folder and make it readable by anyone with the link. Returns the Drive file id. */
export async function uploadToDrive(name: string, mime: string, data: Buffer): Promise<string> {
  const boundary = 'vs' + Math.random().toString(36).slice(2)
  const meta = JSON.stringify({ name, parents: [driveEnv().folderId] })
  const body = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: ${mime}\r\n\r\n`),
    data, Buffer.from(`\r\n--${boundary}--`)])
  const r = await g('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id&supportsAllDrives=true', { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body })
  const { id } = await r.json() as any
  await g(`https://www.googleapis.com/drive/v3/files/${id}/permissions?supportsAllDrives=true`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role: 'reader', type: 'anyone' }) })
  return id
}
export async function deleteFromDrive(id: string) {
  try { await g(`https://www.googleapis.com/drive/v3/files/${id}?supportsAllDrives=true`, { method: 'DELETE' }) } catch (e: any) { if (!/ 404/.test(e?.message || '')) throw e }
}
