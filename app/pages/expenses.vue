<script setup lang="ts">
const app = useApp()
const f = reactive({ from: monthStart(), to: todayStr(), category: '', method: '', q: '' })
const data = ref<any>({ rows: [], total: 0, by_category: [] })
const cats = ref<any[]>([]); const campaigns = ref<any[]>([])
const tab = ref('history'); const month = ref(todayStr().slice(0, 7)); const monthly = ref<any>(null)
const blank = () => ({ id: 0, category: 'Other', amount: '', date: todayStr(), method: 'cash', campaign_id: '', note: '' })
const form = ref<any>(blank()); const show = ref(false); const newCat = ref('')
async function load() { data.value = await api('/api/expenses/list?' + qstr(f)) }
async function loadMonthly() { monthly.value = await api('/api/expenses/monthly?month=' + month.value) }
async function loadCats() { cats.value = await api('/api/expenses/categories') }
onMounted(async () => { await Promise.all([load(), loadCats(), loadMonthly()]); campaigns.value = await api('/api/lookup/campaigns') })
watch(f, load, { deep: true }); watch(month, loadMonthly)
function add() { form.value = blank(); show.value = true }
function edit(x: any) { form.value = { ...x, campaign_id: x.campaign_id || '' }; show.value = true }
async function save() {
  const b = { ...form.value, campaign_id: form.value.category === 'Facebook Boosting' && form.value.campaign_id ? form.value.campaign_id : null }
  const ok = await attempt(() => api(form.value.id ? '/api/expenses/update/' + form.value.id : '/api/expenses/create', { method: form.value.id ? 'PUT' : 'POST', body: b }), 'Saved')
  if (ok) { show.value = false; load(); loadMonthly(); loadCats() }
}
async function del(x: any) { if (confirm('Delete this expense?') && await attempt(() => api('/api/expenses/remove/' + x.id, { method: 'DELETE' }), 'Deleted')) { load(); loadMonthly() } }
async function addCat() { if (newCat.value && await attempt(() => api('/api/expenses/categories', { method: 'POST', body: { name: newCat.value } }))) { newCat.value = ''; loadCats() } }
async function delCat(c: any) { if (confirm('Delete category ' + c.name + '?') && await attempt(() => api('/api/expenses/categories/' + c.id, { method: 'DELETE' }))) loadCats() }
const cols: Col[] = [{ key: 'date', label: 'Date' }, { key: 'category', label: 'Category' }, { key: 'amount', label: 'Amount' }, { key: 'method', label: 'Method' }, { key: 'campaign', label: 'Campaign' }, { key: 'note', label: 'Note' }]
const catCols: Col[] = [{ key: 'category', label: 'Category' }, { key: 'count', label: 'Entries' }, { key: 'total', label: 'Total' }]
</script>
<template>
  <div>
    <div class="page-head"><h1>Expenses</h1><div class="actions"><button class="btn btn-primary" @click="add">+ Add expense</button></div></div>
    <div class="tabs no-print"><button :class="{ on: tab === 'history' }" @click="tab = 'history'">History</button><button :class="{ on: tab === 'monthly' }" @click="tab = 'monthly'">Monthly report</button><button :class="{ on: tab === 'cats' }" @click="tab = 'cats'">Categories</button></div>

    <div v-if="tab === 'history'">
      <div class="filters no-print">
        <label class="f">From<input v-model="f.from" type="date"></label><label class="f">To<input v-model="f.to" type="date"></label>
        <label class="f">Category<select v-model="f.category"><option value="">All</option><option v-for="c in cats" :key="c.id">{{ c.name }}</option></select></label>
        <label class="f">Method<select v-model="f.method"><option value="">All</option><option v-for="m in app.payment_methods" :key="m">{{ m }}</option></select></label>
        <label class="f">Search<input v-model="f.q" placeholder="note…"></label>
        <ExportBar :rows="data.rows" :cols="cols" filename="expenses" />
      </div>
      <div class="grid g-auto" style="margin-bottom:12px"><StatCard label="Total (filtered)" :value="money(data.total)" :sub="data.rows.length + ' entries'" /></div>
      <div class="grid g2">
        <div class="card"><h2>By category</h2><div v-if="!data.by_category.length" class="muted">No expenses.</div>
          <div v-for="c in data.by_category" :key="c.category" class="spread" style="padding:2px 0"><span>{{ c.category }}</span><b>{{ money(c.total) }}</b></div></div>
      </div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Category</th><th class="r">Amount</th><th>Method</th><th>Campaign</th><th>Note</th><th class="no-print"></th></tr></thead>
        <tbody><tr v-for="x in data.rows" :key="x.id"><td>{{ fmtDate(x.date) }}</td><td>{{ x.category }}</td><td class="r">{{ money(x.amount) }}</td><td>{{ x.method }}</td><td>{{ x.campaign }}</td><td>{{ x.note }}</td>
          <td class="no-print nowrap"><button class="btn btn-sm" @click="edit(x)">Edit</button> <button class="btn btn-sm btn-danger" @click="del(x)">Delete</button></td></tr>
          <tr v-if="!data.rows.length"><td colspan="7" class="empty">No expenses found.</td></tr></tbody></table></div>
    </div>

    <div v-if="tab === 'monthly' && monthly">
      <div class="filters no-print"><label class="f">Month<input v-model="month" type="month"></label><ExportBar :rows="monthly.rows" :cols="cols" filename="expenses-month" /></div>
      <h2 class="print-only">Monthly expense report {{ monthly.month }}</h2>
      <div class="grid g-auto" style="margin-bottom:12px"><StatCard :label="'Total for ' + monthly.month" :value="money(monthly.total)" /></div>
      <h3>By category</h3>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Category</th><th class="r">Entries</th><th class="r">Total</th></tr></thead><tbody>
        <tr v-for="c in monthly.categories" :key="c.category"><td>{{ c.category }}</td><td class="r">{{ c.count }}</td><td class="r">{{ money(c.total) }}</td></tr>
        <tr v-if="!monthly.categories.length"><td colspan="3" class="empty">No expenses this month.</td></tr></tbody>
        <tfoot><tr><td>Total</td><td></td><td class="r">{{ money(monthly.total) }}</td></tr></tfoot></table></div>
      <h3>All entries</h3>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Category</th><th class="r">Amount</th><th>Method</th><th>Note</th></tr></thead><tbody>
        <tr v-for="x in monthly.rows" :key="x.id"><td>{{ fmtDate(x.date) }}</td><td>{{ x.category }}</td><td class="r">{{ money(x.amount) }}</td><td>{{ x.method }}</td><td>{{ x.note }}</td></tr></tbody></table></div>
    </div>

    <div v-if="tab === 'cats'" class="card" style="max-width:480px">
      <h2>Expense categories</h2>
      <div class="row" style="margin-bottom:10px"><input v-model="newCat" placeholder="New category" @keyup.enter="addCat"><button class="btn btn-primary" @click="addCat">Add</button></div>
      <div v-for="c in cats" :key="c.id" class="spread" style="padding:3px 0"><span>{{ c.name }}</span><button class="btn btn-sm btn-danger" @click="delCat(c)">Delete</button></div>
      <p class="muted">A category that already has expenses cannot be deleted.</p>
    </div>

    <AppModal v-model="show" :title="form.id ? 'Edit expense' : 'Add expense'">
      <div class="form-grid">
        <label class="f">Category<select v-model="form.category"><option v-for="c in cats" :key="c.id">{{ c.name }}</option></select></label>
        <label class="f">Amount<input v-model="form.amount" type="number" min="0" step="0.01"></label>
        <label class="f">Date<input v-model="form.date" type="date"></label>
        <label class="f">Payment method<select v-model="form.method"><option v-for="m in app.payment_methods" :key="m">{{ m }}</option></select></label>
        <label v-if="form.category === 'Facebook Boosting'" class="f">Campaign (optional)<select v-model="form.campaign_id"><option value="">None</option><option v-for="c in campaigns" :key="c.id" :value="c.id">{{ c.name }}</option></select></label>
      </div>
      <label class="f" style="margin-top:10px">Note<textarea v-model="form.note" /></label>
      <div class="actions" style="margin-top:12px"><button class="btn btn-primary" @click="save">Save</button><button class="btn" @click="show = false">Cancel</button></div>
    </AppModal>
  </div>
</template>
