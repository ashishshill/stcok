// ---- Toasts ----
export const useToasts = () => useState<{ id: number; msg: string; type: string }[]>('toasts', () => [])
let tid = 0
export function toast(msg: string, type: 'ok' | 'err' | 'info' = 'info') {
  const list = useToasts(); const id = ++tid
  list.value.push({ id, msg, type })
  setTimeout(() => { list.value = list.value.filter(t => t.id !== id) }, type === 'err' ? 6000 : 2500)
}
/** $fetch wrapper: shows an error toast and rethrows. api('/api/products', { method:'POST', body }) */
export async function api<T = any>(url: string, opts: any = {}): Promise<T> {
  try { return await $fetch<T>(url, opts) }
  catch (e: any) {
    if (e?.statusCode === 401 && !location.pathname.startsWith('/login')) { navigateTo('/login'); throw e }
    const msg = e?.data?.statusMessage || e?.data?.message || e?.statusMessage || e?.message || 'Request failed'
    if (!opts.silent) toast(msg, 'err')
    throw e
  }
}
/** Run an async action, return true on success (errors are toasted by api()). */
export async function attempt(fn: () => Promise<any>, okMsg?: string) {
  try { await fn(); if (okMsg) toast(okMsg, 'ok'); return true } catch { return false }
}

// ---- App settings + current user ----
export const useApp = () => useState<Record<string, any>>('app', () => ({ business_name: 'Velora Steps BD', currency_symbol: '৳', payment_methods: ['cash', 'bkash', 'nagad', 'bank'] }))
export const useUser = () => useState<any>('user', () => null)
export async function loadApp() { useApp().value = await $fetch('/api/app') }
export const can = (mod: string) => !!useUser().value?.perms?.includes(mod)

// ---- Formatting ----
export function money(n: any, dec = 0) {
  const v = Number(n || 0); const sym = useApp().value.currency_symbol || '৳'
  return (v < 0 ? '-' : '') + sym + ' ' + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec || 2 })
}
export const qty = (n: any) => Number(n || 0).toLocaleString('en-US')
export function fmtDate(d?: string | null) {
  if (!d) return ''
  const m = String(d).match(/^(\d{4})-(\d{2})-(\d{2})/); if (!m) return String(d)
  const f = useApp().value.date_format || 'DD/MM/YYYY'
  return f === 'YYYY-MM-DD' ? `${m[1]}-${m[2]}-${m[3]}` : f === 'MM/DD/YYYY' ? `${m[2]}/${m[3]}/${m[1]}` : `${m[3]}/${m[2]}/${m[1]}`
}
export function fmtDateTime(d?: string | null) {
  if (!d) return ''
  const s = String(d).replace(' ', 'T'); const dt = new Date(s.endsWith('Z') || s.includes('+') || s.length <= 10 ? s : s + 'Z')
  if (isNaN(+dt)) return String(d)
  const h12 = (useApp().value.time_format || '12h') === '12h'
  return fmtDate(localDateStr(dt)) + ' ' + dt.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: h12 })
}
export function localDateStr(d = new Date()) { const p = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}` }
export const todayStr = () => localDateStr()
export const monthStart = () => { const d = new Date(); d.setDate(1); return localDateStr(d) }
export const daysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return localDateStr(d) }
export const label = (s: string) => String(s || '').replace(/_/g, ' ').replace(/^\w/, c => c.toUpperCase())
export const STATUS_CLASS: Record<string, string> = { delivered: 'ok', shipped: 'info', ready: 'info', processing: 'info', confirmed: 'info', pending: 'warn', cancelled: 'bad', returned: 'bad', available: 'ok', unavailable: 'bad' }
export const qstr = (o: Record<string, any>) => Object.entries(o).filter(([, v]) => v !== '' && v !== null && v !== undefined).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join('&')
export const waLink = (phone: string, text = '') => { const p = String(phone || '').replace(/[^\d]/g, ''); const n = p.startsWith('0') ? '88' + p : p; return `https://wa.me/${n}${text ? '?text=' + encodeURIComponent(text) : ''}` }
export const imgUrl = (u?: string | null) => u || ''

// ---- Export (CSV / Excel / PDF-by-print) ----
export interface Col { key: string; label: string }
const cell = (v: any) => (v === null || v === undefined ? '' : String(v))
function download(name: string, data: string, mime: string) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + data], { type: mime })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
export function exportCsv(name: string, cols: Col[], rows: any[]) {
  const esc = (v: any) => `"${cell(v).replace(/"/g, '""')}"`
  download(name + '.csv', [cols.map(c => esc(c.label)).join(','), ...rows.map(r => cols.map(c => esc(r[c.key])).join(','))].join('\r\n'), 'text/csv;charset=utf-8')
}
export function exportExcel(name: string, cols: Col[], rows: any[]) {
  const h = (v: any) => cell(v).replace(/&/g, '&amp;').replace(/</g, '&lt;')
  const html = `<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"></head><body><table border="1"><tr>${cols.map(c => `<th>${h(c.label)}</th>`).join('')}</tr>${rows.map(r => `<tr>${cols.map(c => `<td>${h(r[c.key])}</td>`).join('')}</tr>`).join('')}</table></body></html>`
  download(name + '.xls', html, 'application/vnd.ms-excel')
}
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let cur = ''; let q = false
  text = text.replace(/^﻿/, '')
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++ } else q = false } else cur += c }
    else if (c === '"') q = true
    else if (c === ',') { row.push(cur); cur = '' }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.some(x => x.trim() !== '')) rows.push(row); row = [] }
    else cur += c
  }
  row.push(cur); if (row.some(x => x.trim() !== '')) rows.push(row)
  return rows
}
