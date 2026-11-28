<script setup lang="ts">
const route = useRoute()
const suppliers = ref<any[]>([]); const lines = ref<any[]>([])
const f = reactive<any>({ supplier_id: '', date: todayStr(), shipping: 0, additional: 0, paid: 0, method: 'cash', note: '' })
const busy = ref(false); const showSup = ref(false); const sup = reactive({ name: '', phone: '', address: '', email: '' })
const showGrid = ref(false); const grid = reactive<any>({ product: null, variants: [], qty: {} as Record<number, any>, price: 0 })
onMounted(async () => {
  suppliers.value = await api('/api/lookup/suppliers')
  if (route.query.draft) {
    try {
      const d = JSON.parse(localStorage.getItem('reorder_draft') || '[]'); localStorage.removeItem('reorder_draft')
      if (d.length) {
        const vs = await api('/api/purchases/variants-by-ids?ids=' + d.map((x: any) => x.variant_id).join(','))
        for (const x of d) { const v = vs.find((y: any) => y.variant_id === x.variant_id); if (v) addLine(v, Number(x.qty) || 1) }
        if (d[0]?.supplier_id) f.supplier_id = d[0].supplier_id
        toast('Reorder list loaded. Check quantities and prices.', 'ok')
      }
    } catch {}
  }
})
function addLine(v: any, q = 1) {
  const ex = lines.value.find(l => l.variant_id === v.variant_id)
  if (ex) { ex.qty += q; return }
  lines.value.push({ variant_id: v.variant_id, name: v.name, color: v.color, size: v.size, sku: v.sku, stock: v.stock, qty: q, price: v.purchase_price || 0 })
}
async function openGrid(v: any) {
  const p = await api('/api/products/' + v.product_id)
  grid.product = p; grid.variants = p.variants; grid.qty = {}; grid.price = p.purchase_price || 0; showGrid.value = true
}
function addGrid() {
  let n = 0
  for (const v of grid.variants) { const q = Math.floor(Number(grid.qty[v.id]) || 0); if (q > 0) { addLine({ variant_id: v.id, name: grid.product.name, color: v.color, size: v.size, sku: v.sku, stock: v.stock, purchase_price: grid.price }, q); const l = lines.value.find(x => x.variant_id === v.id); l.price = grid.price; n++ } }
  if (!n) return toast('Enter at least one quantity', 'err'); showGrid.value = false
}
const gridColors = computed(() => [...new Set(grid.variants.map((v: any) => v.color))] as string[])
const gridSizes = computed(() => [...new Set(grid.variants.map((v: any) => v.size))].sort((a: any, b: any) => (parseFloat(a) || 0) - (parseFloat(b) || 0)) as string[])
const gridVar = (c: string, s: string) => grid.variants.find((v: any) => v.color === c && v.size === s)
const subtotal = computed(() => lines.value.reduce((a, l) => a + (Number(l.qty) || 0) * (Number(l.price) || 0), 0))
const total = computed(() => subtotal.value + (Number(f.shipping) || 0) + (Number(f.additional) || 0))
const due = computed(() => total.value - (Number(f.paid) || 0))
async function addSupplier() {
  const s = await api('/api/suppliers', { method: 'POST', body: sup }); suppliers.value.push(s); f.supplier_id = s.id; showSup.value = false; Object.assign(sup, { name: '', phone: '', address: '', email: '' })
}
async function save() {
  if (!f.supplier_id) return toast('Select a supplier', 'err'); if (!lines.value.length) return toast('Add products', 'err')
  busy.value = true
  try { const r = await api('/api/purchases', { method: 'POST', body: { ...f, items: lines.value } }); toast('Purchase ' + r.invoice_no + ' saved', 'ok'); navigateTo('/purchases/' + r.id) } catch {}
  busy.value = false
}
</script>
<template>
  <div>
    <div class="page-head"><h1>New Purchase</h1><div class="actions"><NuxtLink class="btn" to="/purchases">Back</NuxtLink><button class="btn btn-primary" :disabled="busy" @click="save">Save Purchase</button></div></div>
    <div class="card"><div class="form-grid">
      <label class="f">Supplier *<div class="row"><select v-model="f.supplier_id" style="flex:1"><option value="">Select…</option><option v-for="s in suppliers" :key="s.id" :value="s.id">{{ s.name }}</option></select><button class="btn btn-sm" @click="showSup = true">+ New</button></div></label>
      <label class="f">Purchase date<input v-model="f.date" type="date"></label>
      <label class="f">Note<input v-model="f.note"></label></div></div>
    <div class="card"><h2>Items</h2>
      <div class="row" style="margin-bottom:8px"><div style="flex:1;min-width:240px"><ProductPicker placeholder="Search product to add one variation…" @pick="addLine($event, 1)" /></div>
        <div style="flex:1;min-width:240px"><ProductPicker placeholder="Size-wise entry: pick a product…" @pick="openGrid" /></div></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Product</th><th>Variation</th><th class="r">Current stock</th><th class="r">Qty</th><th class="r">Purchase price</th><th class="r">Amount</th><th></th></tr></thead>
        <tbody><tr v-for="(l, i) in lines" :key="l.variant_id"><td>{{ l.name }}<div class="muted">{{ l.sku }}</div></td><td>{{ l.color }} {{ l.size }}</td><td class="r">{{ l.stock }}</td>
          <td class="r"><input v-model.number="l.qty" type="number" min="1" style="width:80px"></td><td class="r"><input v-model.number="l.price" type="number" min="0" step="0.01" style="width:100px"></td>
          <td class="r">{{ money((l.qty || 0) * (l.price || 0)) }}</td><td><button class="btn btn-sm btn-danger" @click="lines.splice(i, 1)">✕</button></td></tr>
          <tr v-if="!lines.length"><td colspan="7" class="empty">Search a product above to add it.</td></tr></tbody></table></div>
      <div class="grid g2"><div>
        <div class="form-grid"><label class="f">Shipping cost<input v-model.number="f.shipping" type="number" min="0"></label><label class="f">Additional costs<input v-model.number="f.additional" type="number" min="0"></label>
          <label class="f">Paid amount<input v-model.number="f.paid" type="number" min="0"></label><label class="f">Payment method<select v-model="f.method"><option v-for="m in useApp().value.payment_methods" :key="m" :value="m">{{ label(m) }}</option></select></label></div>
        <p class="muted">Shipping + additional costs are spread over the items by value to get the landed cost per pair (used for the average purchase price).</p></div>
        <div class="totals"><div><span>Subtotal</span><b>{{ money(subtotal) }}</b></div><div><span>Shipping</span><span>{{ money(f.shipping) }}</span></div><div><span>Additional</span><span>{{ money(f.additional) }}</span></div><div class="big"><span>Total cost</span><span>{{ money(total) }}</span></div><div><span>Paid</span><span>{{ money(f.paid) }}</span></div><div :class="due > 0.005 ? 'bad' : ''"><span>Due</span><b>{{ money(due) }}</b></div></div></div>
    </div>
    <AppModal v-model="showSup" title="New supplier"><div class="form-grid"><label class="f">Name *<input v-model="sup.name"></label><label class="f">Phone<input v-model="sup.phone"></label><label class="f">Email<input v-model="sup.email"></label><label class="f">Address<input v-model="sup.address"></label></div><p><button class="btn btn-primary" @click="addSupplier">Save supplier</button></p></AppModal>
    <AppModal v-model="showGrid" :title="'Size-wise quantities — ' + (grid.product?.name || '')" wide>
      <label class="f" style="max-width:200px">Purchase price (each)<input v-model.number="grid.price" type="number" min="0"></label>
      <div class="tbl-wrap" style="margin-top:8px"><table class="tbl"><thead><tr><th>Color \ Size</th><th v-for="s in gridSizes" :key="s" class="r">{{ s }}</th></tr></thead>
        <tbody><tr v-for="c in gridColors" :key="c"><td><b>{{ c || '—' }}</b></td><td v-for="s in gridSizes" :key="s" class="r"><input v-if="gridVar(c, s)" v-model="grid.qty[gridVar(c, s).id]" type="number" min="0" style="width:60px" :title="'stock ' + gridVar(c, s).stock"><span v-else class="muted">·</span></td></tr></tbody></table></div>
      <p><button class="btn btn-primary" @click="addGrid">Add to purchase</button></p>
    </AppModal>
  </div>
</template>
