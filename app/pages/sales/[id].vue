<script setup lang="ts">
const route = useRoute(); const app = useApp(); const id = route.params.id
const d = ref<any>(null)
const load = async () => { d.value = await api('/api/sales/' + id) }
onMounted(load)
const s = computed(() => d.value?.sale)
const live = computed(() => s.value && !['cancelled', 'returned'].includes(s.value.status))
const pay = reactive({ show: false, amount: 0, method: 'cash', note: '' })
const refund = reactive({ show: false, amount: 0, method: 'cash' })
const cancel = reactive({ show: false, refund: true, method: '' })
const openPay = () => { pay.amount = s.value.due; pay.show = true }
const openRefund = () => { refund.amount = s.value.paid; refund.show = true }
async function doPay() { if (await attempt(() => api(`/api/sales/${id}/payments`, { method: 'POST', body: pay }), 'Payment added')) { pay.show = false; load() } }
async function doRefund() { if (await attempt(() => api(`/api/sales/${id}/refund`, { method: 'POST', body: refund }), 'Refund recorded')) { refund.show = false; load() } }
async function doCancel() { if (await attempt(() => api(`/api/sales/${id}/cancel`, { method: 'POST', body: { refund: cancel.refund, refund_method: cancel.method || null } }), 'Sale cancelled, stock restored')) { cancel.show = false; load() } }
const shareText = computed(() => s.value ? `Invoice ${s.value.invoice_no} - ${app.value.business_name}\nTotal: ${money(s.value.total)}\nDue: ${money(s.value.due)}` : '')
</script>
<template>
  <div v-if="d">
    <div class="page-head"><h1>{{ s.kind === 'order' ? 'Order' : 'Sale' }} {{ s.invoice_no }} <span class="badge" :class="STATUS_CLASS[s.status]">{{ statusLabel(s.status) }}</span></h1>
      <div class="actions"><NuxtLink class="btn" :to="'/invoice/' + id">Print invoice</NuxtLink>
        <NuxtLink v-if="s.kind === 'order' && can('orders')" class="btn" :to="'/orders/' + id">Open order</NuxtLink>
        <a v-if="s.customer_phone" class="btn" :href="waLink(s.customer_phone, shareText)" target="_blank">WhatsApp</a>
        <NuxtLink v-if="['shipped', 'delivered'].includes(s.status) && can('returns')" class="btn" :to="'/returns/new?sale=' + id">Return / Exchange</NuxtLink>
        <button v-if="live && s.due > 0.01" class="btn btn-primary" @click="openPay">+ Payment</button>
        <button v-if="s.paid > 0" class="btn" @click="openRefund">Refund</button>
        <button v-if="live && !d.returns.length" class="btn btn-danger" @click="cancel.show = true">Cancel sale</button></div></div>
    <div class="grid g2">
      <div class="card"><h2>Details</h2>
        <div>Date: {{ fmtDate(s.date) }} · Channel: {{ s.channel }} <span v-if="d.creator" class="muted">· by {{ d.creator.name || d.creator.username }}</span></div>
        <div>Customer: <NuxtLink v-if="s.customer_id && can('customers')" :to="'/customers/' + s.customer_id">{{ s.customer_name }}</NuxtLink><span v-else>{{ s.customer_name || 'Walk-in' }}</span> {{ s.customer_phone }}</div>
        <div v-if="s.customer_address" class="muted">{{ s.customer_address }}</div><div v-if="s.notes">Notes: {{ s.notes }}</div></div>
      <div class="card"><div class="totals">
        <div><span>Subtotal</span><span>{{ money(s.subtotal) }}</span></div><div v-if="s.discount"><span>Discount {{ s.coupon_code }}</span><span>- {{ money(s.discount) }}</span></div>
        <div v-if="s.delivery_charge"><span>Delivery</span><span>{{ money(s.delivery_charge) }}</span></div><div v-if="s.tax"><span>Tax</span><span>{{ money(s.tax) }}</span></div>
        <div class="big"><span>Total</span><span>{{ money(s.total) }}</span></div><div v-if="s.return_adj"><span>Returns/exchange</span><span>{{ money(s.return_adj) }}</span></div>
        <div><span>Paid (net)</span><span>{{ money(s.paid) }}</span></div><div><b>Due</b><b :class="{ bad: s.due > 0.01 }">{{ money(s.due) }}</b></div></div></div>
    </div>
    <h2>Items</h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Product</th><th>Color</th><th>Size</th><th class="r">Qty</th><th class="r">Price</th><th class="r">Amount</th><th class="r">Returned</th></tr></thead>
      <tbody><tr v-for="i in d.items" :key="i.id"><td>{{ i.name }} <span class="muted">{{ i.sku }}</span></td><td>{{ i.color }}</td><td>{{ i.size }}</td><td class="r">{{ i.qty }}</td><td class="r">{{ money(i.price) }}</td><td class="r">{{ money(i.qty * i.price) }}</td><td class="r">{{ i.returned_qty || '' }}</td></tr></tbody></table></div>
    <h2>Payments</h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Type</th><th>Method</th><th>Note</th><th class="r">Amount</th></tr></thead>
      <tbody><tr v-for="p in d.payments" :key="p.id"><td>{{ fmtDate(p.date) }}</td><td>{{ label(p.kind) }}</td><td>{{ label(p.method) }}</td><td>{{ p.note }}</td><td class="r" :class="{ bad: p.amount < 0 }">{{ money(p.amount) }}</td></tr><tr v-if="!d.payments.length"><td colspan="5" class="empty">No payments</td></tr></tbody></table></div>
    <template v-if="d.returns.length"><h2>Returns & exchanges</h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>#</th><th>Date</th><th>Type</th><th>Items</th><th class="r">Adjustment</th><th class="r">Refund</th></tr></thead>
      <tbody><tr v-for="r in d.returns" :key="r.id"><td><NuxtLink :to="'/returns/' + r.id">#{{ r.id }}</NuxtLink></td><td>{{ fmtDate(r.date) }}</td><td>{{ label(r.kind) }}</td><td><div v-for="x in r.items" :key="x.id">{{ x.direction === 'in' ? '↩' : '➜' }} {{ x.qty }} × {{ x.name }} {{ x.color }} {{ x.size }} <span v-if="x.condition === 'damaged'" class="badge bad">damaged</span></div></td><td class="r">{{ money(r.adjustment) }}</td><td class="r">{{ money(r.refund_amount) }}</td></tr></tbody></table></div></template>
    <AppModal v-model="pay.show" title="Add payment"><div class="form-grid"><label class="f">Amount<input v-model.number="pay.amount" type="number"></label><label class="f">Method<select v-model="pay.method"><option v-for="m in app.payment_methods" :key="m" :value="m">{{ label(m) }}</option></select></label><label class="f">Note<input v-model="pay.note"></label></div><br><button class="btn btn-primary" @click="doPay">Save payment</button></AppModal>
    <AppModal v-model="refund.show" title="Refund money to customer"><div class="form-grid"><label class="f">Amount<input v-model.number="refund.amount" type="number"></label><label class="f">Refund via<select v-model="refund.method"><option v-for="m in app.payment_methods" :key="m" :value="m">{{ label(m) }}</option></select></label></div><br><button class="btn btn-primary" @click="doRefund">Record refund</button></AppModal>
    <AppModal v-model="cancel.show" title="Cancel this sale?"><p>Stock will be put back. Paid so far: <b>{{ money(s.paid) }}</b>.</p>
      <label v-if="s.paid > 0" class="chk"><input v-model="cancel.refund" type="checkbox"> Refund the paid amount to the customer</label>
      <label v-if="s.paid > 0 && cancel.refund" class="f" style="margin-top:6px">Refund via<select v-model="cancel.method"><option value="">Same method(s) as paid</option><option v-for="m in app.payment_methods" :key="m" :value="m">{{ label(m) }}</option></select></label>
      <br><button class="btn btn-danger" @click="doCancel">Yes, cancel sale</button></AppModal>
  </div>
</template>
