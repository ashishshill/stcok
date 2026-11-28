<script setup lang="ts">
const tab = ref('overview')
const TABS: [string, string][] = [['overview', 'Stock Overview'], ['stock_in', 'Stock In'], ['stock_out', 'Stock Out'], ['adjustment', 'Adjustment'], ['damaged', 'Damaged'], ['lost', 'Lost'], ['return', 'Returned Stock'], ['low', 'Low Stock'], ['history', 'Movement History'], ['valuation', 'Valuation'], ['verify', 'Physical Verification'], ['report', 'Report']]
const MOVE: Record<string, string> = { stock_in: 'Stock In (add stock received outside purchases)', stock_out: 'Stock Out (remove stock, e.g. gift/sample)', adjustment: 'Stock Adjustment (correct a wrong quantity)', damaged: 'Damaged Products (written off)', lost: 'Lost Products (written off)', return: 'Returned Stock (customer returns restocked manually)' }
const cats = ref<any[]>([]); const brands = ref<any[]>([])
onMounted(async () => { [cats.value, brands.value] = await Promise.all([api('/api/lookup/categories'), api('/api/lookup/brands')]); loadStock(); loadLow() })
watch(tab, (t) => { if (t === 'overview' || t === 'report') loadStock(); if (t === 'low') loadLow(); if (t === 'history') loadHist(); if (t === 'valuation') loadVal(); if (t === 'verify') loadVerify() })

// overview / report
const sf = reactive({ q: '', category_id: '', brand_id: '', low: '' }); const stock = ref<any[]>([]); const view = ref('list')
async function loadStock() { stock.value = await api('/api/inventory/stock?' + qstr(sf)) }
let st: any; watch(sf, () => { clearTimeout(st); st = setTimeout(loadStock, 250) })
const tot = computed(() => stock.value.reduce((a, x) => ({ stock: a.stock + x.stock, reserved: a.reserved + x.reserved, cost: a.cost + x.cost_value, retail: a.retail + x.retail_value }), { stock: 0, reserved: 0, cost: 0, retail: 0 }))
const lowT = computed(() => Number(useApp().value.low_stock_threshold || 5))
const SCOLS: Col[] = [{ key: 'name', label: 'Product' }, { key: 'sku', label: 'SKU' }, { key: 'category', label: 'Category' }, { key: 'color', label: 'Color' }, { key: 'size', label: 'Size' }, { key: 'stock', label: 'Stock' }, { key: 'reserved', label: 'Reserved' }, { key: 'available', label: 'Available' }, { key: 'purchase_price', label: 'Cost' }, { key: 'selling_price', label: 'Price' }, { key: 'cost_value', label: 'Cost value' }, { key: 'retail_value', label: 'Retail value' }]
const matrix = computed(() => {
  const m = new Map<number, any>()
  for (const v of stock.value) {
    if (!m.has(v.product_id)) m.set(v.product_id, { name: v.name, sizes: new Set<string>(), colors: new Set<string>(), cell: {} as any })
    const e = m.get(v.product_id); e.sizes.add(v.size); e.colors.add(v.color); e.cell[v.color + '|' + v.size] = v
  }
  return [...m.values()].map(e => ({ ...e, sizes: [...e.sizes].sort((a: any, b: any) => (parseFloat(a) || 0) - (parseFloat(b) || 0) || a.localeCompare(b)), colors: [...e.colors].sort() }))
})

// movement form
const mv = reactive<any>({ variant: null, qty: '', mode: 'delta', unit_cost: '', note: '', date: todayStr() })
const busy = ref(false)
function pickVariant(v: any) { mv.variant = v }
async function submitMove() {
  if (!mv.variant) return toast('Select a product first', 'err')
  if (mv.qty === '' || mv.qty === null) return toast('Enter a quantity', 'err')
  busy.value = true
  const ok = await attempt(() => api('/api/inventory/move', { method: 'POST', body: { variant_id: mv.variant.variant_id, type: tab.value, qty: mv.qty, mode: tab.value === 'adjustment' ? mv.mode : undefined, unit_cost: mv.unit_cost, note: mv.note, date: mv.date } }), 'Stock updated')
  busy.value = false
  if (ok) { const v = await api('/api/lookup/variants?exact=1&q=' + encodeURIComponent(mv.variant.sku), { silent: true }); mv.variant = v.find((x: any) => x.variant_id === mv.variant.variant_id) || null; mv.qty = ''; mv.note = ''; loadStock(); loadLow() }
}
watch(tab, () => { mv.qty = ''; mv.note = ''; mv.mode = 'delta' })

// low stock
const low = ref<any>({ items: [], count: 0, threshold: 5 }); async function loadLow() { low.value = await api('/api/inventory/low-stock') }

// history
const hf = reactive({ q: '', type: '', from: daysAgo(30), to: todayStr() }); const hist = ref<any[]>([])
async function loadHist() { hist.value = await api('/api/inventory/movements?' + qstr(hf)) }
const HCOLS: Col[] = [{ key: 'date', label: 'Date' }, { key: 'type', label: 'Type' }, { key: 'name', label: 'Product' }, { key: 'color', label: 'Color' }, { key: 'size', label: 'Size' }, { key: 'sku', label: 'SKU' }, { key: 'qty', label: 'Qty' }, { key: 'balance_after', label: 'Balance' }, { key: 'note', label: 'Note' }, { key: 'user', label: 'User' }]

// valuation
const val = ref<any>(null); async function loadVal() { val.value = await api('/api/inventory/valuation') }

// verification
const vf = reactive({ category_id: '', brand_id: '', q: '' }); const vrows = ref<any[]>([]); const counted = reactive<Record<number, any>>({}); const vnote = ref('')
async function loadVerify() { vrows.value = await api('/api/inventory/stock?' + qstr(vf)); }
watch(vf, loadVerify)
const diffs = computed(() => vrows.value.filter(v => counted[v.variant_id] !== undefined && counted[v.variant_id] !== '' && Number(counted[v.variant_id]) !== v.stock))
async function applyVerify() {
  if (!diffs.value.length) return toast('No differences to apply', 'err')
  if (!confirm(`Apply ${diffs.value.length} stock correction(s)?`)) return
  const r = await api('/api/inventory/verify', { method: 'POST', body: { note: vnote.value, items: diffs.value.map(v => ({ variant_id: v.variant_id, counted: counted[v.variant_id] })) } })
  toast(`Applied: ${r.changed} changed (+${r.plus} / -${r.minus})`, 'ok'); Object.keys(counted).forEach(k => delete counted[k as any]); loadVerify(); loadStock()
}
const print = () => window.print()
</script>
<template>
  <div>
    <div class="page-head"><h1>Inventory</h1><span v-if="low.count" class="badge bad no-print" style="cursor:pointer" @click="tab = 'low'">{{ low.count }} low stock alert(s)</span></div>
    <div class="tabs no-print"><button v-for="t in TABS" :key="t[0]" :class="{ on: tab === t[0] }" @click="tab = t[0]">{{ t[1] }}</button></div>

    <!-- Overview / Report -->
    <template v-if="tab === 'overview' || tab === 'report'">
      <div class="filters no-print">
        <label class="f">Search<input v-model="sf.q" placeholder="Product / SKU / color"></label>
        <label class="f">Category<select v-model="sf.category_id"><option value="">All</option><option v-for="c in cats" :key="c.id" :value="c.id">{{ c.name }}</option></select></label>
        <label class="f">Brand<select v-model="sf.brand_id"><option value="">All</option><option v-for="c in brands" :key="c.id" :value="c.id">{{ c.name }}</option></select></label>
        <label class="chk"><input v-model="sf.low" type="checkbox" true-value="1" false-value=""> Low stock only</label>
        <label v-if="tab === 'overview'" class="f">View<select v-model="view"><option value="list">Variation list</option><option value="matrix">Size × Color matrix</option></select></label>
        <ExportBar :rows="stock" :cols="SCOLS" filename="inventory-report" />
      </div>
      <h2 v-if="tab === 'report'" class="print-only">Inventory Report — {{ fmtDate(todayStr()) }}</h2>
      <div class="grid g4" style="margin-bottom:12px"><StatCard label="Total stock (pairs)" :value="qty(tot.stock)" :sub="'Reserved ' + qty(tot.reserved)" /><StatCard label="Available" :value="qty(tot.stock - tot.reserved)" /><StatCard label="Stock value (cost)" :value="money(tot.cost)" /><StatCard label="Stock value (retail)" :value="money(tot.retail)" /></div>
      <div v-if="tab === 'overview' && view === 'matrix'">
        <div v-for="m in matrix" :key="m.name" class="tbl-wrap"><table class="tbl"><thead><tr><th>{{ m.name }}</th><th v-for="s in m.sizes" :key="s" class="r">{{ s }}</th></tr></thead>
          <tbody><tr v-for="c in m.colors" :key="c"><td><b>{{ c || '—' }}</b></td><td v-for="s in m.sizes" :key="s" class="r"><template v-if="m.cell[c + '|' + s]"><span :class="{ bad: m.cell[c + '|' + s].available <= lowT }">{{ m.cell[c + '|' + s].stock }}</span><span v-if="m.cell[c + '|' + s].reserved" class="muted"> ({{ m.cell[c + '|' + s].reserved }})</span></template><span v-else class="muted">·</span></td></tr></tbody></table></div>
        <p class="muted">Numbers = stock, (brackets) = reserved. Red = low.</p>
      </div>
      <div v-else class="tbl-wrap"><table class="tbl"><thead><tr><th>Product</th><th>SKU</th><th>Color</th><th>Size</th><th class="r">Stock</th><th class="r">Reserved</th><th class="r">Available</th><th class="r">Cost</th><th class="r">Cost value</th><th class="r">Retail value</th></tr></thead>
        <tbody><tr v-for="v in stock" :key="v.variant_id"><td>{{ v.name }}</td><td>{{ v.sku }}</td><td>{{ v.color }}</td><td>{{ v.size }}</td><td class="r">{{ v.stock }}</td><td class="r">{{ v.reserved }}</td><td class="r" :class="{ bad: v.available <= lowT }">{{ v.available }}</td><td class="r">{{ money(v.purchase_price) }}</td><td class="r">{{ money(v.cost_value) }}</td><td class="r">{{ money(v.retail_value) }}</td></tr>
          <tr v-if="!stock.length"><td colspan="10" class="empty">No stock rows.</td></tr></tbody>
        <tfoot><tr><td colspan="4">Total</td><td class="r">{{ qty(tot.stock) }}</td><td class="r">{{ qty(tot.reserved) }}</td><td class="r">{{ qty(tot.stock - tot.reserved) }}</td><td></td><td class="r">{{ money(tot.cost) }}</td><td class="r">{{ money(tot.retail) }}</td></tr></tfoot></table></div>
    </template>

    <!-- Movement forms -->
    <div v-else-if="MOVE[tab]" class="card" style="max-width:720px">
      <h2>{{ MOVE[tab] }}</h2>
      <label class="f">Product / variation<ProductPicker autofocus @pick="pickVariant" /></label>
      <p v-if="mv.variant"><b>{{ mv.variant.name }}</b> — {{ mv.variant.color }} {{ mv.variant.size }} ({{ mv.variant.sku }}) · Stock <b>{{ mv.variant.stock }}</b>, reserved {{ mv.variant.reserved }}</p>
      <div class="form-grid">
        <label v-if="tab === 'adjustment'" class="f">Adjust by<select v-model="mv.mode"><option value="delta">Add / subtract (+5 or -3)</option><option value="set">Set to counted quantity</option></select></label>
        <label class="f">{{ tab === 'adjustment' ? (mv.mode === 'set' ? 'New quantity' : 'Change (+/-)') : 'Quantity' }}<input v-model.number="mv.qty" type="number" :min="tab === 'adjustment' ? undefined : 1"></label>
        <label v-if="tab === 'stock_in' || tab === 'return'" class="f">Unit cost (optional)<input v-model="mv.unit_cost" type="number" min="0"></label>
        <label class="f">Date<input v-model="mv.date" type="date"></label>
      </div>
      <label class="f" style="margin-top:8px">Reason / note {{ ['adjustment', 'damaged', 'lost'].includes(tab) ? '*' : '' }}<input v-model="mv.note"></label>
      <p><button class="btn btn-primary" :disabled="busy" @click="submitMove">Save</button></p>
    </div>

    <!-- Low stock -->
    <template v-else-if="tab === 'low'">
      <p class="muted">Items with available stock at or below <b>{{ low.threshold }}</b> (change in Settings). {{ low.out_of_stock }} out of stock.</p>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Product</th><th>SKU</th><th>Color</th><th>Size</th><th class="r">Stock</th><th class="r">Reserved</th><th class="r">Available</th></tr></thead>
        <tbody><tr v-for="v in low.items" :key="v.variant_id"><td>{{ v.name }}</td><td>{{ v.sku }}</td><td>{{ v.color }}</td><td>{{ v.size }}</td><td class="r">{{ v.stock }}</td><td class="r">{{ v.reserved }}</td><td class="r bad">{{ v.available }}</td></tr>
          <tr v-if="!low.items.length"><td colspan="7" class="empty">Nothing is low on stock.</td></tr></tbody></table></div>
    </template>

    <!-- History -->
    <template v-else-if="tab === 'history'">
      <div class="filters no-print"><label class="f">Search<input v-model="hf.q" placeholder="Product / SKU"></label>
        <label class="f">Type<select v-model="hf.type"><option value="">All</option><option v-for="t in ['opening', 'stock_in', 'stock_out', 'adjustment', 'damaged', 'lost', 'return', 'purchase', 'purchase_return', 'sale', 'sale_reverse', 'exchange_out', 'verification']" :key="t" :value="t">{{ label(t) }}</option></select></label>
        <label class="f">From<input v-model="hf.from" type="date"></label><label class="f">To<input v-model="hf.to" type="date"></label><button class="btn" @click="loadHist">Show</button><ExportBar :rows="hist" :cols="HCOLS" filename="stock-movements" /></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Type</th><th>Product</th><th>Variation</th><th class="r">Qty</th><th class="r">Balance</th><th>Note</th><th>User</th></tr></thead>
        <tbody><tr v-for="m in hist" :key="m.id"><td>{{ fmtDate(m.date) }}</td><td><span class="badge">{{ label(m.type) }}</span></td><td>{{ m.name }}</td><td>{{ m.color }} {{ m.size }} <span class="muted">{{ m.sku }}</span></td><td class="r" :class="m.qty < 0 ? 'bad' : 'ok'">{{ m.qty > 0 ? '+' : '' }}{{ m.qty }}</td><td class="r">{{ m.balance_after }}</td><td>{{ m.note }}</td><td>{{ m.user }}</td></tr>
          <tr v-if="!hist.length"><td colspan="8" class="empty">No movements in this range.</td></tr></tbody></table></div>
    </template>

    <!-- Valuation -->
    <template v-else-if="tab === 'valuation' && val">
      <div class="grid g4" style="margin-bottom:12px"><StatCard label="Pairs in stock" :value="qty(val.total.qty)" /><StatCard label="Value at purchase cost" :value="money(val.total.cost_value)" /><StatCard label="Value at selling price" :value="money(val.total.retail_value)" /><StatCard label="Potential profit" :value="money(val.potential_profit)" tone="ok" /></div>
      <div class="actions no-print" style="margin-bottom:8px"><ExportBar :rows="val.categories" :cols="[{ key: 'category', label: 'Category' }, { key: 'variants', label: 'Variations' }, { key: 'qty', label: 'Qty' }, { key: 'cost_value', label: 'Cost value' }, { key: 'retail_value', label: 'Retail value' }]" filename="stock-valuation" /></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Category</th><th class="r">Variations</th><th class="r">Qty</th><th class="r">Cost value</th><th class="r">Retail value</th></tr></thead>
        <tbody><tr v-for="c in val.categories" :key="c.category"><td>{{ c.category }}</td><td class="r">{{ c.variants }}</td><td class="r">{{ qty(c.qty) }}</td><td class="r">{{ money(c.cost_value) }}</td><td class="r">{{ money(c.retail_value) }}</td></tr></tbody>
        <tfoot><tr><td>Total</td><td></td><td class="r">{{ qty(val.total.qty) }}</td><td class="r">{{ money(val.total.cost_value) }}</td><td class="r">{{ money(val.total.retail_value) }}</td></tr></tfoot></table></div>
    </template>

    <!-- Physical verification -->
    <template v-else-if="tab === 'verify'">
      <p class="muted no-print">Print the sheet, count the shelves, enter the counted quantity. Differences are shown; "Apply" corrects the system stock (logged as "verification").</p>
      <div class="filters no-print"><label class="f">Category<select v-model="vf.category_id"><option value="">All</option><option v-for="c in cats" :key="c.id" :value="c.id">{{ c.name }}</option></select></label>
        <label class="f">Brand<select v-model="vf.brand_id"><option value="">All</option><option v-for="c in brands" :key="c.id" :value="c.id">{{ c.name }}</option></select></label>
        <label class="f">Search<input v-model="vf.q"></label><button class="btn" @click="print">Print sheet</button></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Product</th><th>SKU</th><th>Color</th><th>Size</th><th class="r">System</th><th class="r">Counted</th><th class="r">Difference</th></tr></thead>
        <tbody><tr v-for="v in vrows" :key="v.variant_id"><td>{{ v.name }}</td><td>{{ v.sku }}</td><td>{{ v.color }}</td><td>{{ v.size }}</td><td class="r">{{ v.stock }}</td>
          <td class="r"><input v-model="counted[v.variant_id]" type="number" min="0" style="width:80px" class="no-print"><span class="print-only">______</span></td>
          <td class="r" :class="counted[v.variant_id] !== undefined && counted[v.variant_id] !== '' && Number(counted[v.variant_id]) !== v.stock ? (Number(counted[v.variant_id]) > v.stock ? 'ok' : 'bad') : ''">{{ counted[v.variant_id] === undefined || counted[v.variant_id] === '' ? '' : Number(counted[v.variant_id]) - v.stock }}</td></tr>
          <tr v-if="!vrows.length"><td colspan="7" class="empty">No items.</td></tr></tbody></table></div>
      <div class="row no-print"><input v-model="vnote" placeholder="Note (optional)" style="width:260px"><button class="btn btn-primary" :disabled="!diffs.length" @click="applyVerify">Apply {{ diffs.length }} difference(s)</button></div>
    </template>
  </div>
</template>
