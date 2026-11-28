<script setup lang="ts">
const route = useRoute(); const d = ref<any>(null)
const pay = reactive<any>({ amount: '', method: 'cash', date: todayStr(), note: '' }); const showRet = ref(false); const ret = reactive<any>({ qty: {} as Record<number, any>, note: '', date: todayStr() })
async function load() { d.value = await api('/api/purchases/' + route.params.id); pay.amount = d.value.purchase.due > 0 ? d.value.purchase.due : '' }
onMounted(load)
async function addPay() { if (await attempt(() => api(`/api/purchases/${route.params.id}/payments`, { method: 'POST', body: pay }), 'Payment saved')) { pay.note = ''; load() } }
const uniqueItems = computed(() => { const seen = new Set(); return (d.value?.items || []).filter((i: any) => !seen.has(i.variant_id) && seen.add(i.variant_id)) })
async function doReturn() {
  const items = Object.entries(ret.qty).map(([variant_id, q]) => ({ variant_id: Number(variant_id), qty: Number(q) })).filter(i => i.qty > 0)
  if (!items.length) return toast('Enter quantities to return', 'err')
  if (await attempt(() => api(`/api/purchases/${route.params.id}/return`, { method: 'POST', body: { items, note: ret.note, date: ret.date } }), 'Purchase return saved')) { showRet.value = false; ret.qty = {}; load() }
}
const print = () => window.print()
</script>
<template>
  <div v-if="d">
    <div class="page-head no-print"><h1>Purchase {{ d.purchase.invoice_no }}</h1><div class="actions"><NuxtLink class="btn" to="/purchases">Back</NuxtLink><button class="btn" @click="print">Print / PDF</button><button class="btn" @click="showRet = true">Purchase return</button></div></div>
    <div class="card">
      <div class="spread"><div><h2 class="print-only">{{ useApp().value.business_name }} — Purchase Invoice</h2><b>Invoice:</b> {{ d.purchase.invoice_no }}<br><b>Date:</b> {{ fmtDate(d.purchase.date) }}<br><b>Supplier:</b> <NuxtLink :to="`/suppliers/${d.purchase.supplier_id}`">{{ d.purchase.supplier_name }}</NuxtLink> <span class="muted">{{ d.purchase.supplier_phone }}</span><br><span v-if="d.purchase.note"><b>Note:</b> {{ d.purchase.note }}</span></div>
        <div class="totals"><div><span>Subtotal</span><span>{{ money(d.purchase.subtotal) }}</span></div><div><span>Shipping</span><span>{{ money(d.purchase.shipping) }}</span></div><div><span>Additional</span><span>{{ money(d.purchase.additional) }}</span></div><div class="big"><span>Total</span><span>{{ money(d.purchase.total) }}</span></div><div><span>Returns</span><span>-{{ money(d.purchase.return_amount) }}</span></div><div><span>Paid</span><span>{{ money(d.purchase.paid) }}</span></div><div :class="d.purchase.due > 0.005 ? 'bad' : 'ok'"><b>Due</b><b>{{ money(d.purchase.due) }}</b></div></div></div></div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Product</th><th>Variation</th><th class="r">Qty</th><th class="r">Price</th><th class="r">Landed cost</th><th class="r">Amount</th><th class="r">Returned</th></tr></thead>
      <tbody><tr v-for="i in d.items" :key="i.id"><td>{{ i.name }}<div class="muted">{{ i.sku }}</div></td><td>{{ i.color }} {{ i.size }}</td><td class="r">{{ i.qty }}</td><td class="r">{{ money(i.price) }}</td><td class="r">{{ money(i.landed_cost, 2) }}</td><td class="r">{{ money(i.qty * i.price) }}</td><td class="r">{{ i.returned }}</td></tr></tbody></table></div>
    <div class="grid g2">
      <div class="card"><h2>Payments</h2><table class="tbl"><thead><tr><th>Date</th><th>Method</th><th>Note</th><th class="r">Amount</th></tr></thead><tbody><tr v-for="p in d.payments" :key="p.id"><td>{{ fmtDate(p.date) }}</td><td>{{ label(p.method) }}</td><td>{{ p.note }}</td><td class="r">{{ money(p.amount) }}</td></tr><tr v-if="!d.payments.length"><td colspan="4" class="empty">No payments yet.</td></tr></tbody></table>
        <div v-if="d.purchase.due > 0.005" class="no-print" style="margin-top:10px"><h3>Add payment</h3><div class="form-grid"><label class="f">Amount<input v-model.number="pay.amount" type="number" min="0"></label><label class="f">Method<select v-model="pay.method"><option v-for="m in d.methods" :key="m" :value="m">{{ label(m) }}</option></select></label><label class="f">Date<input v-model="pay.date" type="date"></label><label class="f">Note<input v-model="pay.note"></label></div><p><button class="btn btn-primary" @click="addPay">Save payment</button></p></div></div>
      <div class="card"><h2>Purchase returns</h2><div v-for="r in d.returns" :key="r.id" style="margin-bottom:8px"><b>{{ fmtDate(r.date) }}</b> — {{ money(r.amount) }} <span class="muted">{{ r.note }}</span><div v-for="x in r.items" :key="x.id" class="muted">{{ x.name }} {{ x.color }} {{ x.size }} × {{ x.qty }}</div></div><div v-if="!d.returns.length" class="empty">No returns.</div></div>
    </div>
    <AppModal v-model="showRet" title="Purchase return (goods sent back to supplier)" wide>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Product</th><th>Variation</th><th class="r">Bought</th><th class="r">Returnable</th><th class="r">Return qty</th></tr></thead>
        <tbody><tr v-for="i in uniqueItems" :key="i.variant_id"><td>{{ i.name }}</td><td>{{ i.color }} {{ i.size }}</td><td class="r">{{ i.qty }}</td><td class="r">{{ i.returnable }}</td><td class="r"><input v-model="ret.qty[i.variant_id]" type="number" min="0" :max="i.returnable" style="width:80px" :disabled="i.returnable <= 0"></td></tr></tbody></table></div>
      <div class="form-grid"><label class="f">Date<input v-model="ret.date" type="date"></label><label class="f">Note<input v-model="ret.note"></label></div>
      <p class="muted">Stock is reduced and the amount is deducted from what you owe the supplier.</p><button class="btn btn-primary" @click="doReturn">Save return</button>
    </AppModal>
  </div>
</template>
