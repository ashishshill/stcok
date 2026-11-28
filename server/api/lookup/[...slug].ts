import { defineApi, qs, like } from '../../utils/api'
import { all } from '../../utils/db'

// Shared pick-lists available to every logged-in user.
export default defineApi('/api/lookup', r => {
  r.get('/categories', () => all('SELECT * FROM categories ORDER BY name'))
  r.get('/brands', () => all('SELECT * FROM brands ORDER BY name'))
  r.get('/suppliers', () => all('SELECT id,name,phone FROM suppliers WHERE active=1 ORDER BY name'))
  r.get('/campaigns', () => all('SELECT id,name,platform FROM campaigns ORDER BY id DESC'))
  r.get('/expense-categories', () => all('SELECT * FROM expense_categories ORDER BY name'))
  r.get('/offers', () => all("SELECT * FROM offers WHERE active=1 AND (start_date IS NULL OR start_date='' OR start_date<=date('now','localtime')) AND (end_date IS NULL OR end_date='' OR end_date>=date('now','localtime')) ORDER BY name"))
  r.get('/customers', (e) => {
    const q = qs(e).q || ''
    return all('SELECT c.id,c.name,c.phone,c.address,c.email,c.type, d.due FROM customers c JOIN v_customer_due d ON d.customer_id=c.id WHERE c.name LIKE ? OR c.phone LIKE ? ORDER BY c.name LIMIT 30', like(q), like(q))
  })
  // Variant search for POS / purchases / orders / inventory / returns.
  // ?q= matches product name, sku, barcode, variant sku/barcode, color. ?exact=1 -> only exact barcode/sku match.
  r.get('/variants', (e) => {
    const { q = '', exact = '' } = qs(e); const lim = Math.min(Number(qs(e).limit) || 30, 300)
    const s = q.trim()
    const where = ['p.archived=0', 'v.archived=0']; const params: any[] = []
    if (exact) { where.push('(v.barcode=? OR v.sku=? OR p.barcode=? OR p.sku=?)'); params.push(s, s, s, s) }
    else if (s) { where.push('(p.name LIKE ? OR p.sku LIKE ? OR p.barcode LIKE ? OR v.sku LIKE ? OR v.barcode LIKE ? OR v.color LIKE ?)'); params.push(...Array(6).fill(like(s))) }
    return all(`SELECT v.id variant_id, v.product_id, p.name, p.sku product_sku, COALESCE(NULLIF(v.sku,''),p.sku) sku, COALESCE(NULLIF(v.barcode,''),p.barcode) barcode,
        v.color, v.size, v.stock, v.reserved, v.stock - v.reserved available, p.purchase_price, p.selling_price, p.discount_price,
        COALESCE(p.discount_price, p.selling_price) price, p.status, json_extract(p.images,'$[0]') image, c.name category, b.name brand
      FROM variants v JOIN products p ON p.id=v.product_id LEFT JOIN categories c ON c.id=p.category_id LEFT JOIN brands b ON b.id=p.brand_id
      WHERE ${where.join(' AND ')} ORDER BY p.name, v.color, CAST(v.size AS INTEGER), v.size LIMIT ${lim}`, ...params)
  })
})
