<script setup lang="ts">
const f = reactive({ q: '', category_id: '', brand_id: '', status: '', archived: '', low: '' })
const rows = ref<any[]>([]); const cats = ref<any[]>([]); const brands = ref<any[]>([])
const showImport = ref(false); const importRows = ref<any[]>([]); const importResult = ref<any>(null); const busy = ref(false)
async function load() { rows.value = await api('/api/products?' + qstr(f)) }
onMounted(async () => { [cats.value, brands.value] = await Promise.all([api('/api/lookup/categories'), api('/api/lookup/brands')]); load() })
let t: any; watch(f, () => { clearTimeout(t); t = setTimeout(load, 250) })
const low = computed(() => Number(useApp().value.low_stock_threshold || 5))
async function archive(p: any) { if (confirm(`Archive "${p.name}"? It will be hidden from sales and lists.`)) { await api(`/api/products/${p.id}/archive`, { method: 'POST' }); load() } }
async function restore(p: any) { await api(`/api/products/${p.id}/restore`, { method: 'POST' }); load() }
async function del(p: any) { if (confirm(`Permanently delete "${p.name}"? Only possible when there is no history.`)) { if (await attempt(() => api(`/api/products/${p.id}`, { method: 'DELETE' }), 'Deleted')) load() } }
const COLS: Col[] = ['name', 'sku', 'barcode', 'category', 'brand', 'description', 'purchase_price', 'selling_price', 'discount_price', 'status', 'color', 'size', 'stock'].map(k => ({ key: k, label: k }))
async function exportData(kind: 'csv' | 'excel') { const data = await api('/api/products/export'); (kind === 'csv' ? exportCsv : exportExcel)('products-' + todayStr(), COLS, data) }
function template() { exportCsv('product-import-template', COLS, [{ name: 'Sample Sneaker', sku: '', barcode: '', category: 'Sneakers', brand: 'Velora', description: 'Example', purchase_price: 900, selling_price: 1500, discount_price: '', status: 'available', color: 'Black', size: '40', stock: 5 }, { name: 'Sample Sneaker', sku: '', barcode: '', category: 'Sneakers', brand: 'Velora', description: '', purchase_price: 900, selling_price: 1500, discount_price: '', status: 'available', color: 'Black', size: '41', stock: 3 }]) }
async function pickFile(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]; if (!file) return
  const table = parseCsv(await file.text()); if (table.length < 2) return toast('File has no data rows', 'err')
  const head = table[0].map(h => h.trim().toLowerCase())
  importRows.value = table.slice(1).map(r => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()]))); importResult.value = null
}
async function doImport() { busy.value = true; try { importResult.value = await api('/api/products/import', { method: 'POST', body: { rows: importRows.value } }); load() } catch {} busy.value = false }
</script>
<template>
  <div>
    <div class="page-head"><h1>Products</h1>
      <div class="actions"><button class="btn" @click="exportData('csv')">Export CSV</button><button class="btn" @click="exportData('excel')">Export Excel</button><button class="btn" @click="showImport = true">Import CSV</button><NuxtLink class="btn btn-primary" to="/products/new">+ Add Product</NuxtLink></div></div>
    <div class="filters">
      <label class="f">Search<input v-model="f.q" placeholder="Name / SKU / barcode"></label>
      <label class="f">Category<select v-model="f.category_id"><option value="">All</option><option v-for="c in cats" :key="c.id" :value="c.id">{{ c.name }}</option></select></label>
      <label class="f">Brand<select v-model="f.brand_id"><option value="">All</option><option v-for="c in brands" :key="c.id" :value="c.id">{{ c.name }}</option></select></label>
      <label class="f">Status<select v-model="f.status"><option value="">All</option><option value="available">Available</option><option value="unavailable">Unavailable</option></select></label>
      <label class="f">Show<select v-model="f.archived"><option value="">Active</option><option value="1">Archived</option></select></label>
      <label class="chk"><input v-model="f.low" type="checkbox" true-value="1" false-value=""> Low stock only</label>
    </div>
    <div class="tbl-wrap"><table class="tbl">
      <thead><tr><th></th><th>Product</th><th>SKU</th><th>Category</th><th>Brand</th><th class="r">Cost</th><th class="r">Price</th><th class="r">Stock</th><th>Status</th><th></th></tr></thead>
      <tbody>
        <tr v-for="p in rows" :key="p.id">
          <td><img v-if="p.image" :src="p.image" class="thumb"></td>
          <td><NuxtLink :to="`/products/${p.id}`"><b>{{ p.name }}</b></NuxtLink><div class="muted">{{ p.variants }} variation(s)</div></td>
          <td>{{ p.sku }}</td><td>{{ p.category }}</td><td>{{ p.brand }}</td>
          <td class="r">{{ money(p.purchase_price) }}</td>
          <td class="r">{{ money(p.selling_price) }}<div v-if="p.discount_price" class="ok">{{ money(p.discount_price) }}</div></td>
          <td class="r" :class="{ bad: p.stock - p.reserved <= low }">{{ p.stock }}<div v-if="p.reserved" class="muted">res. {{ p.reserved }}</div></td>
          <td><span class="badge" :class="STATUS_CLASS[p.status]">{{ p.status }}</span></td>
          <td class="nowrap"><NuxtLink class="btn btn-sm" :to="`/products/${p.id}`">Edit</NuxtLink>
            <button v-if="!p.archived" class="btn btn-sm" @click="archive(p)">Archive</button><template v-else><button class="btn btn-sm" @click="restore(p)">Restore</button> <button class="btn btn-sm btn-danger" @click="del(p)">Delete</button></template></td>
        </tr>
        <tr v-if="!rows.length"><td colspan="10" class="empty">No products found.</td></tr>
      </tbody></table></div>
    <AppModal v-model="showImport" title="Import products (CSV)" wide>
      <p class="muted">One row per variation (color + size). Rows with the same SKU/name are grouped into one product. Missing categories/brands are created. Existing products only get new variations added.</p>
      <div class="row"><input type="file" accept=".csv,text/csv" @change="pickFile"><button class="btn" @click="template">Download sample CSV</button></div>
      <p v-if="importRows.length">{{ importRows.length }} rows ready. <button class="btn btn-primary" :disabled="busy" @click="doImport">Import now</button></p>
      <div v-if="importResult" class="card"><b>Done:</b> {{ importResult.created }} created, {{ importResult.updated }} existing matched, {{ importResult.variants }} variations added.
        <div v-for="er in importResult.errors" :key="er.line" class="bad">Row {{ er.line }}: {{ er.message }}</div></div>
    </AppModal>
  </div>
</template>
