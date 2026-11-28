import { get, run, localDate } from './db'
import { bad } from './api'

export type MoveType = 'opening' | 'stock_in' | 'stock_out' | 'adjustment' | 'damaged' | 'lost' | 'return' | 'purchase' | 'purchase_return' | 'sale' | 'sale_reverse' | 'exchange_out' | 'verification'
export interface Move { variantId: number; type: MoveType; qty: number /* signed */; unitCost?: number | null; refType?: string; refId?: number; note?: string; userId?: number; date?: string; allowNegative?: boolean }

/** Change physical stock of a variant and log a movement. Returns new stock balance. */
export function moveStock(m: Move): number {
  const v = get<any>('SELECT v.id, v.stock, v.reserved, p.name FROM variants v JOIN products p ON p.id=v.product_id WHERE v.id=?', m.variantId)
  if (!v) throw bad('Variant not found')
  const next = v.stock + m.qty
  if (next < 0 && !m.allowNegative) throw bad(`Not enough stock for "${v.name}" (have ${v.stock}, need ${-m.qty})`)
  run('UPDATE variants SET stock=? WHERE id=?', next, m.variantId)
  run(`INSERT INTO stock_movements(variant_id,type,qty,balance_after,unit_cost,ref_type,ref_id,note,user_id,date) VALUES (?,?,?,?,?,?,?,?,?,?)`,
    m.variantId, m.type, m.qty, next, m.unitCost ?? null, m.refType ?? null, m.refId ?? null, m.note ?? null, m.userId ?? null, m.date || localDate())
  return next
}
/** Change reserved quantity (orders waiting for shipment). Does not touch stock or log movement. */
export function reserveStock(variantId: number, delta: number) {
  run('UPDATE variants SET reserved = MAX(0, reserved + ?) WHERE id=?', delta, variantId)
}
/** Available = stock - reserved */
export const availableStock = (variantId: number) => { const v = get<any>('SELECT stock,reserved FROM variants WHERE id=?', variantId); return v ? v.stock - v.reserved : 0 }
