<script setup lang="ts">
const LIST: [string, string][] = [['daily-sales', 'Daily Sales'], ['weekly-sales', 'Weekly Sales'], ['monthly-sales', 'Monthly Sales'], ['yearly-sales', 'Yearly Sales'], ['product-wise-sales', 'Product-wise Sales'], ['size-wise-sales', 'Size-wise Sales'], ['category-wise-sales', 'Category-wise Sales'], ['best-selling', 'Best-Selling Products'], ['slow-moving', 'Slow-Moving Products'], ['inventory', 'Inventory Report'], ['purchase', 'Purchase Report'], ['supplier', 'Supplier Report'], ['customer', 'Customer Report'], ['expense', 'Expense Report'], ['profit-loss', 'Profit & Loss Report'], ['payment', 'Payment Report'], ['return', 'Return Report']]
const route = useRoute()
const name = ref(String(route.query.r || 'daily-sales'))
const f = reactive({ from: monthStart(), to: todayStr() })
const rep = ref<any>(null); const loading = ref(false)
async function load() { loading.value = true; try { rep.value = await api(`/api/reports/${name.value}?` + qstr(f)) } finally { loading.value = false } }
onMounted(load); watch([name, f], load, { deep: true })
const COUNT = new Set(['orders', 'qty', 'stock', 'reserved', 'available', 'sold', 'count', 'sales', 'days_since_last_sale'])
const TEXT = new Set(['date', 'period', 'name', 'sku', 'color', 'size', 'phone', 'type', 'invoice_no', 'supplier', 'category', 'method', 'note', 'kind', 'reason', 'items', 'refund_method', 'last_order', 'last_sale', 'item'])
function cell(k: string, v: any, row: any) {
  if (v === null || v === undefined || v === '') return ''
  if (row?.item === 'Net margin %' && k === 'amount') return v + '%'
  if (TEXT.has(k) && k !== 'count') return k.endsWith('date') || k === 'last_order' || k === 'last_sale' ? fmtDate(v) : v
  if (typeof v === 'number') return COUNT.has(k) ? qty(v) : money(v, 2)
  return v
}
const exportRows = computed(() => !rep.value ? [] : rep.value.totals ? [...rep.value.rows, { [rep.value.cols[0].key]: 'TOTAL', ...rep.value.totals }] : rep.value.rows)
const noRange = computed(() => ['inventory'].includes(name.value))
</script>
<template>
  <div>
    <div class="page-head"><h1>Reports &amp; Analytics</h1></div>
    <div class="filters no-print">
      <label class="f">Report<select v-model="name"><option v-for="r in LIST" :key="r[0]" :value="r[0]">{{ r[1] }}</option></select></label>
      <label v-if="!noRange" class="f">From<input v-model="f.from" type="date"></label><label v-if="!noRange" class="f">To<input v-model="f.to" type="date"></label>
      <button class="btn" @click="f.from = todayStr(); f.to = todayStr()">Today</button>
      <button class="btn" @click="f.from = daysAgo(6); f.to = todayStr()">7 days</button>
      <button class="btn" @click="f.from = monthStart(); f.to = todayStr()">This month</button>
      <button class="btn" @click="f.from = todayStr().slice(0, 4) + '-01-01'; f.to = todayStr()">This year</button>
      <button class="btn" @click="f.from = ''; f.to = ''">All time</button>
      <ExportBar v-if="rep" :rows="exportRows" :cols="rep.cols" :filename="name" />
    </div>
    <div v-if="rep">
      <h2>{{ rep.title }} <span v-if="!noRange" class="muted" style="font-weight:400;font-size:13px">{{ f.from ? fmtDate(f.from) : 'start' }} – {{ f.to ? fmtDate(f.to) : 'today' }}</span></h2>
      <div class="tbl-wrap"><table class="tbl">
        <thead><tr><th v-for="c in rep.cols" :key="c.key" :class="{ r: !TEXT.has(c.key) }">{{ c.label }}</th></tr></thead>
        <tbody><tr v-for="(r, i) in rep.rows" :key="i" :style="['Revenue', 'Gross profit', 'Net profit'].includes(r.item) ? 'font-weight:700;background:#f9fafb' : ''"><td v-for="c in rep.cols" :key="c.key" :class="{ r: !TEXT.has(c.key) }">{{ cell(c.key, r[c.key], r) }}</td></tr>
          <tr v-if="!rep.rows.length"><td :colspan="rep.cols.length" class="empty">No data for this report and date range.</td></tr></tbody>
        <tfoot v-if="rep.totals && rep.rows.length"><tr><td v-for="(c, i) in rep.cols" :key="c.key" :class="{ r: !TEXT.has(c.key) }">{{ i === 0 ? 'Total' : rep.totals[c.key] !== undefined ? cell(c.key, rep.totals[c.key], {}) : '' }}</td></tr></tfoot>
      </table></div>
      <p v-if="rep.note" class="muted">{{ rep.note }}</p>
      <template v-for="s in rep.sections || []" :key="s.title">
        <h2>{{ s.title }} <ExportBar :rows="s.rows" :cols="s.cols" :filename="name + '-' + s.title.toLowerCase().replace(/ /g, '-')" /></h2>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th v-for="c in s.cols" :key="c.key">{{ c.label }}</th></tr></thead>
          <tbody><tr v-for="(r, i) in s.rows" :key="i"><td v-for="c in s.cols" :key="c.key" :class="{ r: c.key === 'amount' }">{{ c.key === 'amount' ? money(r[c.key], 2) : c.key === 'date' ? fmtDate(r[c.key]) : r[c.key] }}</td></tr>
            <tr v-if="!s.rows.length"><td :colspan="s.cols.length" class="empty">No rows.</td></tr></tbody></table></div>
      </template>
    </div>
    <div v-else class="muted">Loading…</div>
  </div>
</template>
