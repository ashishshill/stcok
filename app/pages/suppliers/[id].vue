<script setup lang="ts">
const route = useRoute(); const d = ref<any>(null)
const pay = reactive<any>({ amount: '', purchase_id: '', method: 'cash', date: todayStr(), note: '' })
async function load() { d.value = await api('/api/suppliers/' + route.params.id); pay.amount = d.value.supplier.due > 0 ? d.value.supplier.due : '' }
onMounted(load)
async function save(force = false) {
  try { await api(`/api/suppliers/${route.params.id}/payments`, { method: 'POST', body: { ...pay, purchase_id: pay.purchase_id || null, force } }); toast('Payment saved', 'ok'); pay.note = ''; load() }
  catch (e: any) { if (!force && String(e?.data?.statusMessage || '').startsWith('Amount is more') && confirm('This is more than the amount due (advance payment). Save anyway?')) save(true) }
}
const dueP = computed(() => (d.value?.purchases || []).filter((p: any) => p.due > 0.005))
const COLS: Col[] = [{ key: 'date', label: 'Date' }, { key: 'type', label: 'Type' }, { key: 'ref', label: 'Invoice' }, { key: 'note', label: 'Note' }, { key: 'debit', label: 'Purchase (Dr)' }, { key: 'credit', label: 'Paid/Returned (Cr)' }, { key: 'balance', label: 'Balance due' }]
</script>
<template>
  <div v-if="d">
    <div class="page-head"><h1>{{ d.supplier.name }}</h1><div class="actions no-print"><NuxtLink class="btn" to="/suppliers">Back</NuxtLink><ExportBar :rows="d.ledger" :cols="COLS" :filename="'ledger-' + d.supplier.name" /></div></div>
    <div class="card"><div class="muted">{{ d.supplier.phone }} {{ d.supplier.email }} {{ d.supplier.address }}</div><div v-if="d.supplier.notes">{{ d.supplier.notes }}</div></div>
    <div class="grid g3" style="margin-bottom:12px"><StatCard label="Total purchases (net of returns)" :value="money(d.supplier.total_purchases)" /><StatCard label="Total payments" :value="money(d.supplier.total_payments)" /><StatCard label="Due to supplier" :value="money(d.supplier.due)" tone="bad" /></div>
    <div class="card no-print"><h2>Make payment</h2><div class="form-grid"><label class="f">Amount<input v-model.number="pay.amount" type="number" min="0"></label>
      <label class="f">For purchase (optional)<select v-model="pay.purchase_id"><option value="">General payment</option><option v-for="p in dueP" :key="p.id" :value="p.id">{{ p.invoice_no }} — due {{ money(p.due) }}</option></select></label>
      <label class="f">Method<select v-model="pay.method"><option v-for="m in d.methods" :key="m" :value="m">{{ label(m) }}</option></select></label><label class="f">Date<input v-model="pay.date" type="date"></label><label class="f">Note<input v-model="pay.note"></label></div><p><button class="btn btn-primary" @click="save(false)">Save payment</button></p></div>
    <h2>Ledger</h2>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Type</th><th>Invoice</th><th>Note</th><th class="r">Purchase</th><th class="r">Paid / Returned</th><th class="r">Balance due</th></tr></thead>
      <tbody><tr v-for="(l, i) in d.ledger" :key="i"><td>{{ fmtDate(l.date) }}</td><td>{{ l.type }}</td><td><NuxtLink v-if="l.purchase_id" :to="`/purchases/${l.purchase_id}`">{{ l.ref }}</NuxtLink></td><td>{{ l.note }}</td><td class="r">{{ l.debit ? money(l.debit) : '' }}</td><td class="r">{{ l.credit ? money(l.credit) : '' }}</td><td class="r"><b>{{ money(l.balance) }}</b></td></tr><tr v-if="!d.ledger.length"><td colspan="7" class="empty">No transactions.</td></tr></tbody></table></div>
    <h2>Payment history</h2>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Method</th><th>Invoice</th><th>Note</th><th class="r">Amount</th></tr></thead><tbody><tr v-for="p in d.payments" :key="p.id"><td>{{ fmtDate(p.date) }}</td><td>{{ label(p.method) }}</td><td>{{ p.invoice_no }}</td><td>{{ p.note }}</td><td class="r">{{ money(p.amount) }}</td></tr><tr v-if="!d.payments.length"><td colspan="5" class="empty">No payments.</td></tr></tbody></table></div>
  </div>
</template>
