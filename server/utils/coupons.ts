import { get } from './db'
import { localDate } from './db'
import { bad } from './api'

/** Validate a coupon code against a subtotal. Throws bad() when not usable. Returns the discount amount + coupon row. */
export function applyCoupon(code: string, subtotal: number) {
  const c = get<any>('SELECT * FROM coupons WHERE code = ? COLLATE NOCASE', String(code || '').trim())
  const t = localDate()
  if (!c || !c.active) throw bad('Invalid coupon code')
  if (c.start_date && c.start_date > t) throw bad('Coupon is not active yet')
  if (c.end_date && c.end_date < t) throw bad('Coupon has expired')
  if (c.max_uses && c.used >= c.max_uses) throw bad('Coupon usage limit reached')
  if (subtotal < c.min_amount) throw bad(`Minimum order amount for this coupon is ${c.min_amount}`)
  const discount = Math.min(subtotal, c.type === 'percent' ? Math.round(subtotal * c.value) / 100 : c.value)
  return { discount, coupon: c }
}
