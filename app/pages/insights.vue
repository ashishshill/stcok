<script setup lang="ts">
const tab = ref('reorder')
const days = ref(30); const lead = ref(14); const cover = ref(30)
const reorder = ref<any>({ rows: [] }); const pred = ref<any>({ rows: [] }); const analysis = ref<any>({ insights: [] })
const f = reactive({ from: daysAgo(29), to: todayStr() })
const sel = ref<Record<number, boolean>>({}); const qtys = ref<Record<number, number>>({})
const q = ref('')
async function loadReorder() {
  reorder.value = await api(`/api/insights/reorder?days=${days.value}&lead=${lead.value}&cover=${cover.value}`)
  sel.value = {}; qtys.value = {}; reorder.value.rows.forEach((r: any) => { sel.value[r.variant_id] = true; qtys.value[r.variant_id] = r.suggested })
}
async function loadPred() { pred.value = await api('/api/insights/prediction?days=' + days.value) }
async function loadAnalysis() { analysis.value = await api('/api/insights/analysis?' + qstr(f)) }
onMounted(() => { loadReorder(); loadPred(); loadAnalysis() })
watch([days, lead, cover], () => { loadReorder(); loadPred() }); watch(f, loadAnalysis, { deep: true })
const chosen = computed(() => reorder.value.rows.filter((r: any) => sel.value[r.variant_id] && qtys.value[r.variant_id] > 0))
function draft() {
  const items = chosen.value.map((r: any) => ({ variant_id: r.variant_id, qty: Number(qtys.value[r.variant_id]) }))
  if (!items.length) return toast('Select at least one item', 'err')
  localStorage.setItem('reorder_draft', JSON.stringify(items)); navigateTo('/purchases/new?draft=1')
}
const allOn = computed({ get: () => reorder.value.rows.length > 0 && reorder.value.rows.every((r: any) => sel.value[r.variant_id]), set: (v: boolean) => reorder.value.rows.forEach((r: any) => (sel.value[r.variant_id] = v)) })
const predRows = computed(() => pred.value.rows.filter((r: any) => !q.value || (r.name + ' ' + r.color + ' ' + r.size + ' ' + r.sku).toLowerCase().includes(q.value.toLowerCase())))
const predCols: Col[] = [{ key: 'name', label: 'Product' }, { key: 'color', label: 'Color' }, { key: 'size', label: 'Size' }, { key: 'available', label: 'Available' }, { key: 'sold', label: 'Sold' }, { key: 'avg_daily', label: 'Avg/day' }, { key: 'days_left', label: 'Days left' }, { key: 'stockout_date', label: 'Stock-out date' }]
</script>
<template>
  <div>
    <div class="page-head"><h1>Stock Insights</h1><span class="muted">Calculated locally from your own sales — no external service.</span></div>
    <div class="tabs no-print"><button :class="{ on: tab === 'reorder' }" @click="tab = 'reorder'">Reorder suggestions</button><button :class="{ on: tab === 'pred' }" @click="tab = 'pred'">Stock prediction</button><button :class="{ on: tab === 'analysis' }" @click="tab = 'analysis'">Sales analysis</button></div>

    <div v-if="tab !== 'analysis'" class="filters no-print">
      <label class="f">Sales history used<select v-model.number="days"><option :value="30">Last 30 days</option><option :value="60">Last 60 days</option><option :value="90">Last 90 days</option></select></label>
      <label v-if="tab === 'reorder'" class="f">Supplier lead time (days)<input v-model.number="lead" type="number" min="1"></label>
      <label v-if="tab === 'reorder'" class="f">Days of stock to cover<input v-model.number="cover" type="number" min="1"></label>
      <label v-if="tab === 'pred'" class="f">Search<input v-model="q" placeholder="product / sku"></label>
      <ExportBar v-if="tab === 'pred'" :rows="predRows" :cols="predCols" filename="stock-prediction" />
    </div>

    <div v-if="tab === 'reorder'">
      <p class="muted">Shown: variants that will run out within {{ lead }} days, or are at/below the low-stock level ({{ reorder.threshold }}). Suggested qty = average daily sales × {{ cover }} days − available stock.</p>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th><input v-model="allOn" type="checkbox"></th><th>Product</th><th>Variant</th><th class="r">Available</th><th class="r">Avg/day</th><th class="r">Days left</th><th class="r">Order qty</th></tr></thead><tbody>
        <tr v-for="r in reorder.rows" :key="r.variant_id"><td><input v-model="sel[r.variant_id]" type="checkbox"></td><td>{{ r.name }}</td><td>{{ r.color }} {{ r.size }}</td><td class="r" :class="{ bad: r.available <= 0 }">{{ r.available }}</td><td class="r">{{ r.avg_daily }}</td><td class="r">{{ r.days_left ?? '—' }}</td><td class="r"><input v-model.number="qtys[r.variant_id]" type="number" min="0" style="width:70px"></td></tr>
        <tr v-if="!reorder.rows.length"><td colspan="7" class="empty">Nothing needs reordering right now.</td></tr></tbody></table></div>
      <button class="btn btn-primary" :disabled="!chosen.length" @click="draft">Create purchase draft ({{ chosen.length }} items)</button>
    </div>

    <div v-if="tab === 'pred'">
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Product</th><th>Variant</th><th class="r">Available</th><th class="r">Sold ({{ days }}d)</th><th class="r">Avg / day</th><th class="r">Days of stock left</th><th>Predicted stock-out</th></tr></thead><tbody>
        <tr v-for="r in predRows" :key="r.variant_id"><td>{{ r.name }}</td><td>{{ r.color }} {{ r.size }}</td><td class="r">{{ r.available }}</td><td class="r">{{ r.sold }}</td><td class="r">{{ r.avg_daily }}</td>
          <td class="r" :class="{ bad: r.days_left !== null && r.days_left < 14 }">{{ r.days_left ?? 'no sales' }}</td><td>{{ r.stockout_date ? fmtDate(r.stockout_date) : '' }}</td></tr>
        <tr v-if="!predRows.length"><td colspan="7" class="empty">No variants.</td></tr></tbody></table></div>
      <p class="muted">Prediction assumes future sales continue at the recent average (delivered + shipped orders). Variants with no recent sales have no prediction.</p>
    </div>

    <div v-if="tab === 'analysis'">
      <div class="filters no-print"><label class="f">From<input v-model="f.from" type="date"></label><label class="f">To<input v-model="f.to" type="date"></label></div>
      <div class="card"><h2>What the numbers say</h2><ul style="margin:0;padding-left:20px"><li v-for="(t, i) in analysis.insights" :key="i" style="margin-bottom:6px">{{ t }}</li></ul></div>
    </div>
  </div>
</template>
