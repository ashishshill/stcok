import { all, get, run } from './db'
export function getSetting(key: string, fallback = ''): string { return get<{ value: string }>('SELECT value FROM settings WHERE key=?', key)?.value ?? fallback }
export function setSetting(key: string, value: string) { run('INSERT INTO settings(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', key, String(value ?? '')) }
export function allSettings(): Record<string, string> { return Object.fromEntries(all('SELECT key,value FROM settings').map((r: any) => [r.key, r.value])) }
export const paymentMethods = () => getSetting('payment_methods', 'cash,bkash,nagad,bank').split(',').map(s => s.trim()).filter(Boolean)

/** Next document number, e.g. nextNumber('sale') -> INV-000001. kinds: sale | order | purchase */
export function nextNumber(kind: 'sale' | 'order' | 'purchase'): string {
  const key = `counter_${kind}`
  const n = Number(getSetting(key, '0')) + 1
  setSetting(key, String(n))
  const prefix = getSetting(`${kind}_prefix`, kind === 'sale' ? 'INV-' : kind === 'order' ? 'ORD-' : 'PUR-')
  return prefix + String(n).padStart(Number(getSetting('number_padding', '6')), '0')
}
