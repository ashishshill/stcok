<script setup lang="ts">
const route = useRoute(); const isNew = computed(() => route.params.id === 'new')
const p = reactive<any>({ name: '', sku: '', barcode: '', category_id: '', brand_id: '', description: '', images: [], purchase_price: 0, selling_price: 0, discount_price: '', status: 'available', variants: [] })
const cats = ref<any[]>([]); const brands = ref<any[]>([]); const busy = ref(false)
const gen = reactive({ colors: '', sizes: '' })
onMounted(async () => {
  [cats.value, brands.value] = await Promise.all([api('/api/lookup/categories'), api('/api/lookup/brands')])
  gen.sizes = useApp().value.default_sizes || ''
  if (!isNew.value) { const d = await api('/api/products/' + route.params.id); Object.assign(p, d, { category_id: d.category_id || '', brand_id: d.brand_id || '', discount_price: d.discount_price ?? '' }) }
})
async function addNew(kind: 'categories' | 'brands') {
  const name = prompt(kind === 'categories' ? 'New category name' : 'New brand name'); if (!name) return
  const r = await api('/api/products/' + kind, { method: 'POST', body: { name } })
  const list = kind === 'categories' ? cats : brands; if (!list.value.find(x => x.id === r.id)) list.value.push(r)
  if (kind === 'categories') p.category_id = r.id; else p.brand_id = r.id
}
async function upload(e: Event) {
  const files = Array.from((e.target as HTMLInputElement).files || [])
  for (const file of files) { const fd = new FormData(); fd.append('file', file); const r = await api('/api/upload', { method: 'POST', body: fd }); p.images.push(r.url) }
  ;(e.target as HTMLInputElement).value = ''
}
// ---- Google Drive media (images + videos, downloadable by anyone with the link) ----
const media = ref<any[]>([]); const drive = ref<any>({ configured: false, connected: false }); const mediaBusy = ref(false); const preview = ref<any>(null)
async function loadMedia() {
  drive.value = await api('/api/drive/status', { silent: true }).catch(() => drive.value)
  if (!isNew.value) media.value = await api('/api/drive/media/' + route.params.id, { silent: true }).catch(() => [])
}
onMounted(loadMedia)
async function uploadMedia(e: Event) {
  const input = e.target as HTMLInputElement; const files = Array.from(input.files || []); if (!files.length) return
  mediaBusy.value = true
  try {
    const fd = new FormData(); files.forEach(f => fd.append('file', f))
    const r = await api('/api/drive/upload/' + route.params.id, { method: 'POST', body: fd })
    media.value.push(...r.media); r.errors.forEach((m: string) => toast(m, 'err'))
    if (r.media.length) toast(r.media.length + ' file(s) uploaded to Google Drive', 'ok')
  } catch {} finally { mediaBusy.value = false; input.value = '' }
}
async function removeMedia(m: any) {
  if (!confirm(`Delete "${m.name}" from this product and from Google Drive?`)) return
  if (await attempt(() => api('/api/drive/media/' + m.id, { method: 'DELETE' }), 'Deleted')) media.value = media.value.filter(x => x.id !== m.id)
}
const list = (s: string) => s.split(/[,\n]/).map(x => x.trim()).filter(Boolean)
function generate() {
  const colors = list(gen.colors); const sizes = list(gen.sizes)
  if (!sizes.length && !colors.length) return toast('Enter colors and/or sizes', 'err')
  for (const c of colors.length ? colors : ['']) for (const s of sizes.length ? sizes : ['']) {
    if (!p.variants.find((v: any) => v.color.toLowerCase() === c.toLowerCase() && v.size.toLowerCase() === s.toLowerCase())) p.variants.push({ color: c, size: s, sku: '', barcode: '', stock: 0 })
  }
}
const addRow = () => p.variants.push({ color: '', size: '', sku: '', barcode: '', stock: 0 })
function removeRow(i: number) { const v = p.variants[i]; if (v.id && v.stock > 0) return toast('This variation has stock. Adjust stock to 0 in Inventory first.', 'err'); p.variants.splice(i, 1) }
// "35, 38" typed into one size box -> separate rows (first keeps the existing stock, new ones start at 0)
function splitRows(): boolean {
  let did = false
  for (let i = 0; i < p.variants.length; i++) {
    const v = p.variants[i]
    const sizes = String(v.size || '').split(/[,;\/]+/).map((x: string) => x.trim()).filter(Boolean)
    const colors = String(v.color || '').split(/[,;\/]+/).map((x: string) => x.trim()).filter(Boolean)
    if (sizes.length <= 1 && colors.length <= 1) { v.size = sizes[0] || ''; v.color = colors[0] || ''; continue }
    const rows: any[] = []
    for (const c of colors.length ? colors : ['']) for (const z of sizes.length ? sizes : ['']) rows.push({ color: c, size: z, sku: '', barcode: '', stock: 0 })
    Object.assign(rows[0], { id: v.id, stock: v.stock, sku: v.sku, barcode: v.barcode })
    p.variants.splice(i, 1, ...rows.filter((r, k) => k === 0 || !p.variants.find((o: any) => o !== v && o.color.toLowerCase() === r.color.toLowerCase() && o.size.toLowerCase() === r.size.toLowerCase())))
    did = true
  }
  return did
}
async function save() {
  if (splitRows()) return toast('Sizes were split into separate rows. Enter the stock for each size, then Save again.', 'err')
  busy.value = true
  try {
    const body = { ...p, variants: p.variants.map((v: any) => ({ ...v })) }
    const r = await api(isNew.value ? '/api/products' : '/api/products/' + route.params.id, { method: isNew.value ? 'POST' : 'PUT', body })
    toast('Product saved', 'ok'); if (isNew.value) navigateTo('/products/' + r.id); else Object.assign(p, r, { discount_price: r.discount_price ?? '', category_id: r.category_id || '', brand_id: r.brand_id || '' })
  } catch {} busy.value = false
}
</script>
<template>
  <div>
    <div class="page-head"><h1>{{ isNew ? 'Add Product' : 'Edit Product' }}</h1><div class="actions"><NuxtLink class="btn" to="/products">Back</NuxtLink><button class="btn btn-primary" :disabled="busy" @click="save">Save</button></div></div>
    <div class="card"><h2>Details</h2><div class="form-grid">
      <label class="f">Name *<input v-model="p.name"></label>
      <label class="f">SKU (auto if blank)<input v-model="p.sku"></label>
      <label class="f">Barcode<input v-model="p.barcode"></label>
      <label class="f">Category<div class="row"><select v-model="p.category_id" style="flex:1"><option value="">-</option><option v-for="c in cats" :key="c.id" :value="c.id">{{ c.name }}</option></select><button type="button" class="btn btn-sm" @click="addNew('categories')">+</button></div></label>
      <label class="f">Brand<div class="row"><select v-model="p.brand_id" style="flex:1"><option value="">-</option><option v-for="c in brands" :key="c.id" :value="c.id">{{ c.name }}</option></select><button type="button" class="btn btn-sm" @click="addNew('brands')">+</button></div></label>
      <label class="f">Status<select v-model="p.status"><option value="available">Available</option><option value="unavailable">Unavailable</option></select></label>
      <label class="f">Purchase price<input v-model.number="p.purchase_price" type="number" min="0" step="0.01"></label>
      <label class="f">Selling price<input v-model.number="p.selling_price" type="number" min="0" step="0.01"></label>
      <label class="f">Discount price (optional)<input v-model="p.discount_price" type="number" min="0" step="0.01"></label>
    </div><label class="f" style="margin-top:10px">Description<textarea v-model="p.description" /></label></div>
    <div class="card"><h2>Images</h2><div class="row"><div v-for="(u, i) in p.images" :key="u" style="text-align:center"><img :src="u" style="width:90px;height:90px;object-fit:cover;border-radius:4px"><br><button class="btn btn-sm btn-danger" @click="p.images.splice(i, 1)">Remove</button></div></div>
      <input type="file" accept="image/*" multiple @change="upload"></div>
    <div class="card"><h2>Photos & videos (Google Drive)</h2>
      <div v-if="isNew" class="muted">Save the product first, then upload photos and videos.</div>
      <div v-else-if="!drive.configured" class="muted">Google Drive is not set up. Add <code>GOOGLE_CLIENT_ID</code>, <code>GOOGLE_CLIENT_SECRET</code> and <code>GOOGLE_DRIVE_FOLDER_ID</code> to the <code>.env</code> file and restart.</div>
      <div v-else-if="!drive.connected" class="muted">Not connected. <a v-if="useUser().value?.role === 'admin'" class="btn btn-sm btn-primary" href="/api/drive/connect">Connect Google Drive</a><span v-else>Ask an admin to connect Google Drive.</span></div>
      <template v-else>
        <div class="row" style="flex-wrap:wrap;gap:10px">
          <div v-for="m in media" :key="m.id" style="width:150px;text-align:center">
            <a href="#" @click.prevent="preview = m"><img :src="m.thumb" referrerpolicy="no-referrer" style="width:150px;height:110px;object-fit:cover;border-radius:4px;background:#e5e7eb"><div v-if="m.kind === 'video'" class="muted">▶ video</div></a>
            <div class="muted" style="font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" :title="m.name">{{ m.name }}</div>
            <a class="btn btn-sm" :href="m.download" target="_blank" rel="noopener">Download</a> <button class="btn btn-sm btn-danger" @click="removeMedia(m)">✕</button>
          </div>
          <div v-if="!media.length" class="muted">No photos or videos yet.</div>
        </div>
        <label class="f" style="margin-top:10px">Add photos / videos (images up to 10 MB, videos up to 200 MB)<input type="file" accept="image/*,video/*" multiple :disabled="mediaBusy" @change="uploadMedia"></label>
        <div v-if="mediaBusy" class="muted">Uploading to Google Drive… please wait.</div>
      </template>
      <div v-if="preview" style="position:fixed;inset:0;background:rgba(0,0,0,.75);z-index:50;display:flex;align-items:center;justify-content:center" @click.self="preview = null">
        <div style="background:#fff;padding:10px;border-radius:8px;width:min(900px,95vw)">
          <iframe v-if="preview.kind === 'video'" :src="preview.preview" style="width:100%;height:60vh;border:0" allow="autoplay" allowfullscreen />
          <img v-else :src="preview.thumb.replace('w600', 'w1600')" referrerpolicy="no-referrer" style="max-width:100%;max-height:75vh;display:block;margin:auto">
          <div class="spread" style="margin-top:8px"><b>{{ preview.name }}</b><span><a class="btn btn-sm" :href="preview.download" target="_blank" rel="noopener">Download</a> <button class="btn btn-sm" @click="preview = null">Close</button></span></div>
        </div>
      </div>
    </div>
    <div class="card"><h2>Variations (color / size) and stock</h2>
      <div class="filters"><label class="f" style="flex:1">Colors (comma separated)<input v-model="gen.colors" placeholder="Black, White, Brown"></label><label class="f" style="flex:2">Sizes (comma separated)<input v-model="gen.sizes"></label><button class="btn" @click="generate">Generate grid</button><button class="btn" @click="addRow">+ Add row</button></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Color</th><th>Size</th><th>Variant SKU (auto)</th><th>Barcode</th><th class="r">{{ isNew ? 'Opening stock' : 'Stock (change in Inventory)' }}</th><th></th></tr></thead>
        <tbody><tr v-for="(v, i) in p.variants" :key="i">
          <td><input v-model="v.color" style="width:110px"></td><td><input v-model="v.size" style="width:70px" title="One size per row" @change="splitRows() && toast('Split into separate rows — set stock for each size', 'ok')"></td><td><input v-model="v.sku" placeholder="auto"></td><td><input v-model="v.barcode"></td>
          <td class="r"><input v-if="!v.id" v-model.number="v.stock" type="number" min="0" style="width:90px"><b v-else>{{ v.stock }}</b></td><td><button class="btn btn-sm btn-danger" @click="removeRow(i)">Remove</button></td></tr>
          <tr v-if="!p.variants.length"><td colspan="6" class="empty">No variations yet. A single default variation is created if you leave this empty.</td></tr></tbody></table></div>
    </div>
  </div>
</template>
