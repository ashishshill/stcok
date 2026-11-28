<script setup lang="ts">
const app = useApp()
const tab = ref('campaigns')
const range = reactive({ from: '', to: '' })
const campaigns = ref<any[]>([]); const boosting = ref<any[]>([]); const ch = ref<any>({ channels: [], insta_monthly: [], insta: [] })
const coupons = ref<any[]>([]); const offers = ref<any[]>([]); const rep = ref<any>({ rows: [], segments: {} })
const sort = ref('orders'); const minOrders = ref(2)
async function loadCamp() { campaigns.value = await api('/api/marketing/campaigns') }
async function loadBoost() { boosting.value = await api('/api/marketing/boosting') }
async function loadCh() { ch.value = await api('/api/marketing/channels?' + qstr(range)) }
async function loadCoupons() { coupons.value = await api('/api/marketing/coupons') }
async function loadOffers() { offers.value = await api('/api/marketing/offers') }
async function loadRep() { rep.value = await api('/api/marketing/repeat') }
onMounted(() => { loadCamp(); loadBoost(); loadCh(); loadCoupons(); loadOffers(); loadRep() }); watch(range, loadCh, { deep: true })

// generic CRUD modal
const modal = ref<'' | 'campaign' | 'coupon' | 'offer' | 'boost'>(''); const form = ref<any>({})
const blanks: Record<string, () => any> = {
  campaign: () => ({ name: '', platform: 'facebook', start_date: todayStr(), end_date: '', budget: 0, status: 'active', notes: '' }),
  coupon: () => ({ code: '', type: 'percent', value: 10, min_amount: 0, max_uses: '', start_date: '', end_date: '', active: 1 }),
  offer: () => ({ name: '', type: 'percent', value: 10, start_date: todayStr(), end_date: '', active: 1, description: '' }),
  boost: () => ({ amount: '', date: todayStr(), method: 'cash', campaign_id: '', note: '' })
}
function open(kind: any, row?: any) { form.value = row ? { ...row } : blanks[kind](); modal.value = kind }
const urls: Record<string, string> = { campaign: 'campaigns', coupon: 'coupons', offer: 'offers', boost: 'boosting' }
async function save() {
  const k = modal.value as string; const id = form.value.id; const base = '/api/marketing/' + urls[k]
  if (await attempt(() => api(id ? `${base}/${id}` : base, { method: id ? 'PUT' : 'POST', body: form.value }), 'Saved')) { modal.value = ''; loadCamp(); loadBoost(); loadCoupons(); loadOffers() }
}
async function del(kind: string, row: any) {
  if (confirm('Delete "' + (row.name || row.code) + '"?') && await attempt(() => api(`/api/marketing/${urls[kind]}/${row.id}`, { method: 'DELETE' }), 'Deleted')) { loadCamp(); loadCoupons(); loadOffers() }
}
const repRows = computed(() => rep.value.rows.filter((r: any) => r.orders >= minOrders.value).sort((a: any, b: any) => sort.value === 'spent' ? b.spent - a.spent : sort.value === 'last' ? String(b.last_order).localeCompare(a.last_order) : sort.value === 'freq' ? (a.avg_days_between ?? 1e9) - (b.avg_days_between ?? 1e9) : b.orders - a.orders))
const repCols: Col[] = [{ key: 'name', label: 'Customer' }, { key: 'phone', label: 'Phone' }, { key: 'orders', label: 'Orders' }, { key: 'spent', label: 'Total spend' }, { key: 'avg_days_between', label: 'Avg days between orders' }, { key: 'last_order', label: 'Last order' }]
const maxCh = computed(() => Math.max(1, ...ch.value.channels.map((x: any) => x.total)))
const val = (x: any) => x.type === 'percent' ? x.value + '%' : money(x.value)
</script>
<template>
  <div>
    <div class="page-head"><h1>Marketing</h1></div>
    <div class="tabs no-print"><button v-for="t in [['campaigns', 'Campaigns'], ['boosting', 'Facebook Boosting'], ['channels', 'Channels & Instagram'], ['coupons', 'Coupons'], ['offers', 'Special Offers'], ['repeat', 'Repeat Customers']]" :key="t[0]" :class="{ on: tab === t[0] }" @click="tab = t[0]">{{ t[1] }}</button></div>

    <div v-if="tab === 'campaigns'">
      <div class="page-head"><span class="muted">Link a sale to a campaign on the POS/order form, and link boosting expenses to a campaign to get ROI.</span><button class="btn btn-primary" @click="open('campaign')">+ New campaign</button></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Campaign</th><th>Platform</th><th>Status</th><th class="r">Budget</th><th class="r">Spend</th><th class="r">Orders</th><th class="r">Revenue</th><th class="r">Profit (before ads)</th><th class="r">Cost / order</th><th class="r">ROI</th><th></th></tr></thead><tbody>
        <tr v-for="c in campaigns" :key="c.id"><td><b>{{ c.name }}</b><div class="muted" style="font-size:12px">{{ fmtDate(c.start_date) }} {{ c.end_date ? '→ ' + fmtDate(c.end_date) : '' }}</div></td><td>{{ c.platform }}</td><td><span class="badge" :class="c.status === 'active' ? 'ok' : c.status === 'paused' ? 'warn' : ''">{{ c.status }}</span></td>
          <td class="r">{{ money(c.budget) }}</td><td class="r">{{ money(c.spend) }}</td><td class="r">{{ c.orders }}</td><td class="r">{{ money(c.revenue) }}</td><td class="r">{{ money(c.profit_before_ads) }}</td><td class="r">{{ c.cost_per_order === null ? '—' : money(c.cost_per_order) }}</td>
          <td class="r" :class="c.roi === null ? '' : c.roi >= 0 ? 'ok' : 'bad'">{{ c.roi === null ? '—' : c.roi.toFixed(0) + '%' }}</td>
          <td class="nowrap"><button class="btn btn-sm" @click="open('campaign', c)">Edit</button> <button class="btn btn-sm btn-danger" @click="del('campaign', c)">Delete</button></td></tr>
        <tr v-if="!campaigns.length"><td colspan="11" class="empty">No campaigns yet.</td></tr></tbody></table></div>
      <p class="muted">ROI = (profit before ad spend − spend) ÷ spend. Only delivered sales count.</p>
    </div>

    <div v-if="tab === 'boosting'">
      <div class="page-head"><span class="muted">All boosting / campaign-linked expenses. Adding here creates a normal expense (Facebook Boosting).</span><button class="btn btn-primary" @click="open('boost')">+ Add boosting expense</button></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Campaign</th><th class="r">Amount</th><th>Method</th><th>Note</th></tr></thead><tbody>
        <tr v-for="x in boosting" :key="x.id"><td>{{ fmtDate(x.date) }}</td><td>{{ x.campaign || '—' }}</td><td class="r">{{ money(x.amount) }}</td><td>{{ x.method }}</td><td>{{ x.note }}</td></tr>
        <tr v-if="!boosting.length"><td colspan="5" class="empty">No boosting expenses.</td></tr></tbody>
        <tfoot><tr><td colspan="2">Total</td><td class="r">{{ money(boosting.reduce((a, x) => a + x.amount, 0)) }}</td><td colspan="2"></td></tr></tfoot></table></div>
      <p class="muted">Edit or delete these from the Expenses page.</p>
    </div>

    <div v-if="tab === 'channels'">
      <div class="filters"><label class="f">From<input v-model="range.from" type="date"></label><label class="f">To<input v-model="range.to" type="date"></label></div>
      <div class="grid g2"><div class="card"><h2>Sales by channel</h2>
        <div v-if="!ch.channels.length" class="muted">No delivered sales.</div>
        <div v-for="c in ch.channels" :key="c.channel" style="margin-bottom:8px"><div class="spread"><span>{{ label(c.channel) }} · {{ c.orders }} sales · profit {{ money(c.profit) }}</span><b>{{ money(c.total) }}</b></div><div style="background:#e5e7eb;height:6px;border-radius:3px"><div :style="{ width: c.total / maxCh * 100 + '%', background: '#2563eb', height: '6px', borderRadius: '3px' }"></div></div></div></div>
        <div class="card"><h2>Instagram sales by month</h2>
          <table class="tbl"><thead><tr><th>Month</th><th class="r">Sales</th><th class="r">Amount</th></tr></thead><tbody><tr v-for="m in ch.insta_monthly" :key="m.month"><td>{{ m.month }}</td><td class="r">{{ m.orders }}</td><td class="r">{{ money(m.total) }}</td></tr><tr v-if="!ch.insta_monthly.length"><td colspan="3" class="empty">No Instagram sales.</td></tr></tbody></table></div></div>
      <h2>Instagram orders</h2>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Invoice</th><th>Customer</th><th class="r">Total</th><th>Status</th></tr></thead><tbody>
        <tr v-for="s in ch.insta" :key="s.id"><td>{{ fmtDate(s.date) }}</td><td><NuxtLink :to="'/sales/' + s.id">{{ s.invoice_no }}</NuxtLink></td><td>{{ s.customer }}</td><td class="r">{{ money(s.total) }}</td><td><span class="badge" :class="STATUS_CLASS[s.status]">{{ s.status }}</span></td></tr>
        <tr v-if="!ch.insta.length"><td colspan="5" class="empty">None.</td></tr></tbody></table></div>
    </div>

    <div v-if="tab === 'coupons'">
      <div class="page-head"><span class="muted">Customers enter the code on the POS / order form.</span><button class="btn btn-primary" @click="open('coupon')">+ New coupon</button></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Code</th><th>Discount</th><th class="r">Min order</th><th class="r">Used</th><th>Valid</th><th>Status</th><th></th></tr></thead><tbody>
        <tr v-for="c in coupons" :key="c.id"><td><b>{{ c.code }}</b></td><td>{{ val(c) }}</td><td class="r">{{ money(c.min_amount) }}</td><td class="r">{{ c.used }}{{ c.max_uses ? ' / ' + c.max_uses : '' }}</td><td>{{ c.start_date ? fmtDate(c.start_date) : 'any' }} → {{ c.end_date ? fmtDate(c.end_date) : 'no end' }}</td><td><span class="badge" :class="c.active ? 'ok' : ''">{{ c.active ? 'active' : 'off' }}</span></td>
          <td class="nowrap"><button class="btn btn-sm" @click="open('coupon', c)">Edit</button> <button class="btn btn-sm btn-danger" @click="del('coupon', c)">Delete</button></td></tr>
        <tr v-if="!coupons.length"><td colspan="7" class="empty">No coupons.</td></tr></tbody></table></div>
    </div>

    <div v-if="tab === 'offers'">
      <div class="page-head"><span class="muted">Active offers appear as selectable discounts on the POS.</span><button class="btn btn-primary" @click="open('offer')">+ New offer</button></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Offer</th><th>Discount</th><th>Valid</th><th>Status</th><th>Description</th><th></th></tr></thead><tbody>
        <tr v-for="o in offers" :key="o.id"><td><b>{{ o.name }}</b></td><td>{{ val(o) }}</td><td>{{ o.start_date ? fmtDate(o.start_date) : 'any' }} → {{ o.end_date ? fmtDate(o.end_date) : 'no end' }}</td><td><span class="badge" :class="o.active ? 'ok' : ''">{{ o.active ? 'active' : 'off' }}</span></td><td>{{ o.description }}</td>
          <td class="nowrap"><button class="btn btn-sm" @click="open('offer', o)">Edit</button> <button class="btn btn-sm btn-danger" @click="del('offer', o)">Delete</button></td></tr>
        <tr v-if="!offers.length"><td colspan="6" class="empty">No offers.</td></tr></tbody></table></div>
    </div>

    <div v-if="tab === 'repeat'">
      <div class="grid g-auto" style="margin-bottom:12px">
        <StatCard label="Customers" :value="rep.segments.total_customers" /><StatCard label="Repeat customers (2+ orders)" :value="rep.segments.repeat" :sub="(rep.segments.repeat_rate || 0).toFixed(0) + '% of buyers'" />
        <StatCard label="One-time buyers" :value="rep.segments.new_one_time" /><StatCard label="Never bought" :value="rep.segments.never_bought" />
      </div>
      <div class="filters"><label class="f">Min. orders<select v-model.number="minOrders"><option :value="1">1+ (all buyers)</option><option :value="2">2+ (repeat)</option><option :value="3">3+</option><option :value="5">5+</option></select></label>
        <label class="f">Sort by<select v-model="sort"><option value="orders">Orders</option><option value="spent">Total spend</option><option value="last">Last order</option><option value="freq">Most frequent</option></select></label><ExportBar :rows="repRows" :cols="repCols" filename="repeat-customers" /></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Customer</th><th>Phone</th><th class="r">Orders</th><th class="r">Total spend</th><th class="r">Avg days between orders</th><th>First</th><th>Last order</th></tr></thead><tbody>
        <tr v-for="r in repRows" :key="r.id"><td><NuxtLink :to="'/customers/' + r.id">{{ r.name }}</NuxtLink> <span v-if="r.type === 'vip'" class="badge info">VIP</span></td><td>{{ r.phone }}</td><td class="r">{{ r.orders }}</td><td class="r">{{ money(r.spent) }}</td><td class="r">{{ r.avg_days_between ?? '—' }}</td><td>{{ fmtDate(r.first_order) }}</td><td>{{ fmtDate(r.last_order) }}</td></tr>
        <tr v-if="!repRows.length"><td colspan="7" class="empty">No customers match.</td></tr></tbody></table></div>
    </div>

    <AppModal :model-value="!!modal" :title="({ campaign: 'Campaign', coupon: 'Coupon', offer: 'Special offer', boost: 'Facebook boosting expense' } as any)[modal]" @update:model-value="modal = ''">
      <div class="form-grid" v-if="modal === 'campaign'">
        <label class="f">Name<input v-model="form.name"></label><label class="f">Platform<select v-model="form.platform"><option>facebook</option><option>instagram</option><option>other</option></select></label>
        <label class="f">Start<input v-model="form.start_date" type="date"></label><label class="f">End<input v-model="form.end_date" type="date"></label>
        <label class="f">Budget<input v-model.number="form.budget" type="number" min="0"></label><label class="f">Status<select v-model="form.status"><option>active</option><option>paused</option><option>ended</option></select></label>
        <label class="f" style="grid-column:1/-1">Notes<textarea v-model="form.notes" /></label></div>
      <div class="form-grid" v-if="modal === 'coupon'">
        <label class="f">Code<input v-model="form.code" style="text-transform:uppercase"></label><label class="f">Type<select v-model="form.type"><option value="percent">Percent %</option><option value="fixed">Fixed amount</option></select></label>
        <label class="f">Value<input v-model.number="form.value" type="number" min="0"></label><label class="f">Minimum order amount<input v-model.number="form.min_amount" type="number" min="0"></label>
        <label class="f">Max uses (blank = unlimited)<input v-model="form.max_uses" type="number" min="0"></label><label class="f">Used so far<input :value="form.used || 0" disabled></label>
        <label class="f">Start<input v-model="form.start_date" type="date"></label><label class="f">End<input v-model="form.end_date" type="date"></label>
        <label class="chk"><input v-model="form.active" type="checkbox" :true-value="1" :false-value="0"> Active</label></div>
      <div class="form-grid" v-if="modal === 'offer'">
        <label class="f">Name<input v-model="form.name"></label><label class="f">Type<select v-model="form.type"><option value="percent">Percent %</option><option value="fixed">Fixed amount</option></select></label>
        <label class="f">Value<input v-model.number="form.value" type="number" min="0"></label><span></span>
        <label class="f">Start<input v-model="form.start_date" type="date"></label><label class="f">End<input v-model="form.end_date" type="date"></label>
        <label class="f" style="grid-column:1/-1">Description<input v-model="form.description"></label><label class="chk"><input v-model="form.active" type="checkbox" :true-value="1" :false-value="0"> Active</label></div>
      <div class="form-grid" v-if="modal === 'boost'">
        <label class="f">Amount<input v-model.number="form.amount" type="number" min="0"></label><label class="f">Date<input v-model="form.date" type="date"></label>
        <label class="f">Payment method<select v-model="form.method"><option v-for="m in app.payment_methods" :key="m">{{ m }}</option></select></label>
        <label class="f">Campaign<select v-model="form.campaign_id"><option value="">None</option><option v-for="c in campaigns" :key="c.id" :value="c.id">{{ c.name }}</option></select></label>
        <label class="f" style="grid-column:1/-1">Note<input v-model="form.note"></label></div>
      <div class="actions" style="margin-top:12px"><button class="btn btn-primary" @click="save">Save</button><button class="btn" @click="modal = ''">Cancel</button></div>
    </AppModal>
  </div>
</template>
