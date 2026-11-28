<script setup lang="ts">
const route = useRoute(); const app = useApp(); const id = route.params.id
const d = ref<any>(null); const ledger = ref<any[]>([]); const edit = reactive<any>({})
async function load() { d.value = await api('/api/customers/' + id); ledger.value = await api(`/api/customers/${id}/ledger`); Object.assign(edit, d.value.customer) }
onMounted(load)
const c = computed(() => d.value?.customer)
async function save(force = false) {
  try { await api('/api/customers/' + id, { method: 'PUT', body: { ...edit, force }, silent: true }); toast('Saved', 'ok'); load() }
  catch (e: any) { if (e?.statusCode === 409) { if (confirm((e.data?.statusMessage || 'Duplicate phone') + '. Save anyway?')) save(true) } else toast(e?.data?.statusMessage || 'Could not save', 'err') }
}
const pay = reactive({ show: false, amount: 0, method: 'cash', note: '' })
async function doPay() { if (await attempt(() => api(`/api/customers/${id}/payments`, { method: 'POST', body: pay }), 'Payment received')) { pay.show = false; load() } }
const lcols: Col[] = [{ key: 'date', label: 'Date' }, { key: 'description', label: 'Description' }, { key: 'debit', label: 'Debit' }, { key: 'credit', label: 'Credit' }, { key: 'balance', label: 'Balance' }]
const lrows = computed(() => ledger.value.map(x => ({ ...x, date: fmtDate(x.date) })))
const link = (s: any) => (s.kind === 'order' && can('orders') ? '/orders/' : '/sales/') + s.id
</script>
<template>
  <div v-if="c">
    <div class="page-head"><h1>{{ c.name }} <span class="badge" :class="c.type === 'vip' ? 'warn' : ''">{{ c.type }}</span></h1>
      <div class="actions"><a v-if="c.phone" class="btn" :href="waLink(c.phone)" target="_blank">WhatsApp</a><button v-if="c.due > 0" class="btn btn-primary" @click="pay.amount = c.due; pay.show = true">Collect due</button><button v-else class="btn" @click="pay.show = true">Receive payment</button></div></div>
    <div class="grid g4" style="margin-bottom:14px"><StatCard label="Total orders" :value="c.orders" /><StatCard label="Total spending" :value="money(c.spending)" /><StatCard label="Due" :value="money(c.due)" :tone="c.due > 0 ? 'bad' : ''" /><StatCard label="Customer since" :value="fmtDate(c.created_at)" /></div>
    <div class="card"><h2>Profile</h2><div class="form-grid"><label class="f">Name<input v-model="edit.name"></label><label class="f">Phone<input v-model="edit.phone"></label><label class="f">Email<input v-model="edit.email"></label><label class="f">Type<select v-model="edit.type"><option value="regular">Regular</option><option value="vip">VIP</option></select></label></div>
      <label class="f" style="margin-top:8px">Address<textarea v-model="edit.address" /></label><label class="f">Customer notes<textarea v-model="edit.notes" /></label><br><button class="btn btn-primary" @click="save()">Save profile</button></div>
    <h2>Purchase history</h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Invoice</th><th>Date</th><th>Status</th><th class="r">Total</th><th class="r">Paid</th><th class="r">Due</th></tr></thead>
      <tbody><tr v-for="s in d.sales" :key="s.id"><td><NuxtLink :to="link(s)">{{ s.invoice_no }}</NuxtLink></td><td>{{ fmtDate(s.date) }}</td><td><span class="badge" :class="STATUS_CLASS[s.status]">{{ statusLabel(s.status) }}</span></td><td class="r">{{ money(s.total + s.return_adj) }}</td><td class="r">{{ money(s.paid) }}</td><td class="r" :class="{ bad: s.due > 0.01 }">{{ money(s.due) }}</td></tr><tr v-if="!d.sales.length"><td colspan="6" class="empty">No purchases yet</td></tr></tbody></table></div>
    <div class="spread"><h2>Ledger</h2><ExportBar :rows="lrows" :cols="lcols" :filename="'ledger-' + c.name" /></div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Description</th><th class="r">Debit (customer owes)</th><th class="r">Credit (paid)</th><th class="r">Balance</th></tr></thead>
      <tbody><tr v-for="(x, i) in ledger" :key="i"><td>{{ fmtDate(x.date) }}</td><td>{{ x.description }}</td><td class="r">{{ x.debit ? money(x.debit) : '' }}</td><td class="r">{{ x.credit ? money(x.credit) : '' }}</td><td class="r">{{ money(x.balance) }}</td></tr><tr v-if="!ledger.length"><td colspan="5" class="empty">No transactions</td></tr></tbody></table></div>
    <AppModal v-model="pay.show" title="Receive payment from customer"><div class="form-grid"><label class="f">Amount<input v-model.number="pay.amount" type="number"></label><label class="f">Method<select v-model="pay.method"><option v-for="m in app.payment_methods" :key="m" :value="m">{{ label(m) }}</option></select></label><label class="f">Note<input v-model="pay.note"></label></div><br><button class="btn btn-primary" @click="doPay">Save payment</button></AppModal>
  </div>
</template>
