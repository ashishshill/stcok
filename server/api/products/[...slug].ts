import { defineApi, body, bad, notFound, qs, like, num, str, uid } from '../../utils/api'
import { all, get, run, tx, today } from '../../utils/db'
import { moveStock } from '../../utils/stock'
import { getSetting } from '../../utils/settings'

const clean = (s: any) => String(s ?? '').trim()
const skuPart = (s: string) => clean(s).toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '')
const variantSku = (sku: string, color: string, size: string) => [sku, skuPart(color), skuPart(size)].filter(Boolean).join('-')

function nameId(table: 'categories' | 'brands', name?: string | null): number | null {
  const n = clean(name); if (!n) return null
  const r = get<any>(`SELECT id FROM ${table} WHERE name=? COLLATE NOCASE`, n)
  return r ? r.id : run(`INSERT INTO ${table}(name) VALUES (?)`, n).id
}

function productWithVariants(id: number) {
  const p = get<any>(`SELECT p.*, c.name category, b.name brand FROM products p LEFT JOIN categories c ON c.id=p.category_id LEFT JOIN brands b ON b.id=p.brand_id WHERE p.id=?`, id)
  if (!p) return null
  p.images = JSON.parse(p.images || '[]')
  p.variants = all('SELECT * FROM variants WHERE product_id=? AND archived=0 ORDER BY color, CAST(size AS INTEGER), size', id)
  return p
}

function saveVariants(productId: number, sku: string, list: any[], userId: number, isNew: boolean) {
  const seen = new Set<string>()
  const keepIds: number[] = []
  for (const v of list || []) {
    const color = clean(v.color), size = clean(v.size)
    const key = color.toLowerCase() + '|' + size.toLowerCase()
    if (seen.has(key)) throw bad(`Duplicate variation: ${color} ${size}`)
    seen.add(key)
    const vsku = clean(v.sku) || variantSku(sku, color, size)
    if (v.id) {
      const ex = get<any>('SELECT id FROM variants WHERE id=? AND product_id=?', v.id, productId)
      if (ex) {
        const dup = get<any>('SELECT id FROM variants WHERE product_id=? AND color=? AND size=? AND id<>?', productId, color, size, v.id)
        if (dup) throw bad(`Variation ${color} ${size} already exists`)
        run('UPDATE variants SET color=?, size=?, sku=?, barcode=?, archived=0 WHERE id=?', color, size, vsku, str(v.barcode), v.id)
        keepIds.push(v.id); continue
      }
    }
    const old = get<any>('SELECT id FROM variants WHERE product_id=? AND color=? AND size=?', productId, color, size)
    let vid: number
    if (old) { vid = old.id; run('UPDATE variants SET archived=0, sku=?, barcode=? WHERE id=?', vsku, str(v.barcode), vid) }
    else vid = run('INSERT INTO variants(product_id,color,size,sku,barcode) VALUES (?,?,?,?,?)', productId, color, size, vsku, str(v.barcode)).id
    keepIds.push(vid)
    const st = Math.max(0, Math.floor(num(v.stock)))
    if (st > 0) moveStock({ variantId: vid, type: 'opening', qty: st, unitCost: null, note: 'Opening stock', userId })
  }
  if (!isNew) {
    for (const v of all<any>('SELECT id FROM variants WHERE product_id=? AND archived=0', productId)) {
      if (keepIds.includes(v.id)) continue
      const used = get<any>(`SELECT (SELECT COUNT(*) FROM sale_items WHERE variant_id=@v)+(SELECT COUNT(*) FROM purchase_items WHERE variant_id=@v)+(SELECT COUNT(*) FROM return_items WHERE variant_id=@v)+(SELECT COUNT(*) FROM stock_movements WHERE variant_id=@v AND type<>'opening') n, (SELECT stock FROM variants WHERE id=@v) stock`.replace(/@v/g, '?'), v.id, v.id, v.id, v.id, v.id)
      if (used.n === 0 && used.stock === 0) { run('DELETE FROM stock_movements WHERE variant_id=?', v.id); run('DELETE FROM variants WHERE id=?', v.id) }
      else if (used.stock !== 0) throw bad('Cannot remove a variation that still has stock. Adjust its stock to 0 first.')
      else run('UPDATE variants SET archived=1 WHERE id=?', v.id)
    }
  }
}

function productInput(b: any) {
  const name = clean(b.name); if (!name) throw bad('Product name is required')
  const status = b.status === 'unavailable' ? 'unavailable' : 'available'
  const disc = b.discount_price === '' || b.discount_price == null ? null : num(b.discount_price)
  return { name, status, disc, purchase: num(b.purchase_price), selling: num(b.selling_price), images: JSON.stringify(Array.isArray(b.images) ? b.images : []) }
}

export default defineApi('/api/products', r => {
  r.get('/', (e) => {
    const q = qs(e); const where: string[] = []; const p: any[] = []
    where.push('p.archived=?'); p.push(q.archived === '1' ? 1 : 0)
    if (q.q) { where.push('(p.name LIKE ? OR p.sku LIKE ? OR p.barcode LIKE ? OR EXISTS(SELECT 1 FROM variants x WHERE x.product_id=p.id AND (x.sku LIKE ? OR x.barcode LIKE ?)))'); p.push(...Array(5).fill(like(q.q))) }
    if (q.category_id) { where.push('p.category_id=?'); p.push(q.category_id) }
    if (q.brand_id) { where.push('p.brand_id=?'); p.push(q.brand_id) }
    if (q.status) { where.push('p.status=?'); p.push(q.status) }
    if (q.low === '1') { where.push('EXISTS(SELECT 1 FROM variants x WHERE x.product_id=p.id AND x.archived=0 AND x.stock - x.reserved <= ?)'); p.push(num(getSetting('low_stock_threshold', '5'))) }
    const rows = all(`SELECT p.id,p.name,p.sku,p.barcode,p.purchase_price,p.selling_price,p.discount_price,p.status,p.archived,p.category_id,p.brand_id, c.name category, b.name brand,
      json_extract(p.images,'$[0]') image, COALESCE(SUM(v.stock),0) stock, COALESCE(SUM(v.reserved),0) reserved, COUNT(v.id) variants
      FROM products p LEFT JOIN categories c ON c.id=p.category_id LEFT JOIN brands b ON b.id=p.brand_id LEFT JOIN variants v ON v.product_id=p.id AND v.archived=0
      WHERE ${where.join(' AND ')} GROUP BY p.id ORDER BY p.id DESC LIMIT ${Math.min(num(q.limit, 500), 2000)}`, ...p)
    return rows
  })
  r.post('/categories', async (e) => { const { name } = await body(e); if (!clean(name)) throw bad('Name required'); const id = nameId('categories', name); return all('SELECT * FROM categories WHERE id=?', id)[0] })
  r.post('/brands', async (e) => { const { name } = await body(e); if (!clean(name)) throw bad('Name required'); const id = nameId('brands', name); return all('SELECT * FROM brands WHERE id=?', id)[0] })

  // Flat export: one row per variant
  r.get('/export', () => all(`SELECT p.name, p.sku, p.barcode, c.name category, b.name brand, p.description, p.purchase_price, p.selling_price, p.discount_price, p.status, v.color, v.size, v.stock
      FROM products p LEFT JOIN categories c ON c.id=p.category_id LEFT JOIN brands b ON b.id=p.brand_id LEFT JOIN variants v ON v.product_id=p.id AND v.archived=0
      WHERE p.archived=0 ORDER BY p.name, v.color, CAST(v.size AS INTEGER)`))

  r.post('/import', async (e) => {
    const userId = uid(e); const { rows } = await body<{ rows: any[] }>(e)
    if (!Array.isArray(rows) || !rows.length) throw bad('No rows')
    const groups = new Map<string, { key: string; rows: { r: any; line: number }[] }>()
    rows.forEach((r, i) => { const k = (clean(r.sku) || clean(r.name)).toLowerCase(); if (!k) return; if (!groups.has(k)) groups.set(k, { key: k, rows: [] }); groups.get(k)!.rows.push({ r, line: i + 2 }) })
    let created = 0, updated = 0, variants = 0; const errors: { line: number; message: string }[] = []
    for (const g of groups.values()) {
      const first = g.rows[0].r
      try {
        tx(() => {
          if (!clean(first.name)) throw bad('Product name is required')
          let ex = clean(first.sku) ? get<any>('SELECT * FROM products WHERE sku=? COLLATE NOCASE', clean(first.sku)) : get<any>('SELECT * FROM products WHERE name=? COLLATE NOCASE AND archived=0', clean(first.name))
          let id: number, sku: string
          if (ex) { id = ex.id; sku = ex.sku; updated++ }
          else {
            const pi = productInput(first)
            id = run(`INSERT INTO products(name,sku,barcode,category_id,brand_id,description,images,purchase_price,selling_price,discount_price,status) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
              pi.name, clean(first.sku) || null, str(first.barcode), nameId('categories', first.category), nameId('brands', first.brand), str(first.description), '[]', pi.purchase, pi.selling, pi.disc, pi.status).id
            sku = clean(first.sku)
            if (!sku) { sku = 'VS-' + String(id).padStart(6, '0'); run('UPDATE products SET sku=? WHERE id=?', sku, id) }
            created++
          }
          const vs = g.rows.map(x => x.r).filter(x => clean(x.color) || clean(x.size) || num(x.stock) > 0 || g.rows.length === 1)
          for (const v of vs) {
            const color = clean(v.color), size = clean(v.size)
            if (get('SELECT id FROM variants WHERE product_id=? AND color=? AND size=?', id, color, size)) continue
            saveVariants(id, sku, [{ color, size, stock: v.stock }], userId, true); variants++
          }
        })
      } catch (er: any) { errors.push({ line: g.rows[0].line, message: `${first.name || g.key}: ${er.statusMessage || er.message}` }) }
    }
    return { created, updated, variants, errors }
  })

  r.get('/:id', (e) => { const p = productWithVariants(num(getRouterParam(e, 'id'))); if (!p) throw notFound('Product'); return p })

  r.post('/', async (e) => {
    const userId = uid(e); const b = await body(e); const pi = productInput(b)
    const sku = clean(b.sku)
    if (sku && get('SELECT id FROM products WHERE sku=? COLLATE NOCASE', sku)) throw bad('SKU already exists')
    return tx(() => {
      const id = run(`INSERT INTO products(name,sku,barcode,category_id,brand_id,description,images,purchase_price,selling_price,discount_price,status) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        pi.name, sku || null, str(b.barcode), b.category_id || null, b.brand_id || null, str(b.description), pi.images, pi.purchase, pi.selling, pi.disc, pi.status).id
      const finalSku = sku || 'VS-' + String(id).padStart(6, '0')
      if (!sku) run('UPDATE products SET sku=? WHERE id=?', finalSku, id)
      let vs = Array.isArray(b.variants) ? b.variants : []
      if (!vs.length) vs = [{ color: '', size: '', stock: 0 }]
      saveVariants(id, finalSku, vs, userId, true)
      return productWithVariants(id)
    })
  })

  r.put('/:id', async (e) => {
    const userId = uid(e); const id = num(getRouterParam(e, 'id')); const b = await body(e); const pi = productInput(b)
    const ex = get<any>('SELECT * FROM products WHERE id=?', id); if (!ex) throw notFound('Product')
    const sku = clean(b.sku) || ex.sku
    if (get('SELECT id FROM products WHERE sku=? COLLATE NOCASE AND id<>?', sku, id)) throw bad('SKU already exists')
    return tx(() => {
      run(`UPDATE products SET name=?,sku=?,barcode=?,category_id=?,brand_id=?,description=?,images=?,purchase_price=?,selling_price=?,discount_price=?,status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`,
        pi.name, sku, str(b.barcode), b.category_id || null, b.brand_id || null, str(b.description), pi.images, pi.purchase, pi.selling, pi.disc, pi.status, id)
      if (Array.isArray(b.variants)) saveVariants(id, sku, b.variants, userId, false)
      return productWithVariants(id)
    })
  })

  r.post('/:id/archive', (e) => { run('UPDATE products SET archived=1 WHERE id=?', num(getRouterParam(e, 'id'))); return { ok: true } })
  r.post('/:id/restore', (e) => { run('UPDATE products SET archived=0 WHERE id=?', num(getRouterParam(e, 'id'))); return { ok: true } })
  r.delete('/:id', (e) => {
    const id = num(getRouterParam(e, 'id'))
    const used = get<any>(`SELECT (SELECT COUNT(*) FROM sale_items si JOIN variants v ON v.id=si.variant_id WHERE v.product_id=@p)+(SELECT COUNT(*) FROM purchase_items pi JOIN variants v ON v.id=pi.variant_id WHERE v.product_id=@p)+(SELECT COUNT(*) FROM return_items ri JOIN variants v ON v.id=ri.variant_id WHERE v.product_id=@p)+(SELECT COUNT(*) FROM stock_movements m JOIN variants v ON v.id=m.variant_id WHERE v.product_id=@p AND m.type<>'opening') n`.replace(/@p/g, '?'), id, id, id, id)
    if (used.n > 0) throw bad('This product has sales/purchase/stock history, so it cannot be deleted. Archive it instead.')
    tx(() => { run('DELETE FROM stock_movements WHERE variant_id IN (SELECT id FROM variants WHERE product_id=?)', id); run('DELETE FROM variants WHERE product_id=?', id); run('DELETE FROM product_media WHERE product_id=?', id); run('DELETE FROM products WHERE id=?', id) })
    return { ok: true }
  })
})
