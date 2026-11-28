<script setup lang="ts">
const route = useRoute(); const app = useApp(); const id = route.params.id
const d = ref<any>(null); const campaigns = ref<any[]>([])
const load = async () => { d.value = await api('/api/orders/' + id) }
onMounted(load)
const s = computed(() => d.value?.sale)
const live = computed(() => s.value && !['cancelled', 'returned'].includes(s.value.status))
const idx = computed(() => ORDER_FLOW.findIndex(x => x.status === s.value?.status))
const next = computed(() => (idx.value >= 0 && idx.value < ORDER_FLOW.length - 1 ? ORDER_FLOW[idx.value + 1] : null))
const editable = computed(() => ['pending', 'confirmed'].includes(s.value?.status))
async function setStatus(status: string, extra: any = {}) { if (await attempt(() => api(`/api/orders/${id}/status`, { method: 'POST', body: { status, ...extra } }), 'Status: ' + statusLabel(status))) load() }
const track = reactive({ courier: '', tracking_no: '', notes: '' })
watch(s, v => { if (v) Object.assign(track, { courier: v.courier || '', tracking_no: v.tracking_no || '', notes: v.notes || '' }) })
const saveTrack = async () => { if (await attempt(() => api('/api/orders/' + id, { method: 'PUT', body: track }), 'Saved')) load() }
const turl = computed(() => trackingUrl(s.value?.courier, s.value?.tracking_no))
// payments / refund / cancel
const pay = reactive({ show: false, amount: 0, method: 'cash', note: '' })
const openPay = () => { pay.amount = s.value.due; pay.show = true }
async function doPay() { if (await attempt(() => api(`/api/orders/${id}/payments`, { method: 'POST', body: pay }), 'Payment added')) { pay.show = false; load() } }
const stop = reactive({ show: false, status: 'cancelled', refund: true, method: '' })
const openStop = (st: string) => { stop.status = st; stop.refund = true; stop.method = ''; stop.show = true }
async function doStop() { stop.show = false; await setStatus(stop.status, { refund: stop.refund, refund_method: stop.method || null }) }
// edit items
const edit = reactive({ show: false, items: [] as any[], delivery_charge: 0, discount: 0 })
async function openEdit() {
  edit.items = d.value.items.map((i: any) => ({ variant_id: i.variant_id, name: i.name, color: i.color, size: i.size, sku: i.sku, qty: i.qty, price: i.price, available: 9999 }))
  edit.delivery_charge = s.value.delivery_charge; edit.discount = s.value.discount; edit.show = true
}
async function doEdit() { if (await attempt(() => api('/api/orders/' + id, { method: 'PUT', body: { items: edit.items.map(i => ({ variant_id: i.variant_id, qty: i.qty, price: i.price })), delivery_charge: edit.delivery_charge, discount: edit.discount } }), 'Order updated')) { edit.show = false; load() } }
// notifications
const msgs = computed(() => s.value ? [['Confirmed', app.value.msg_order_confirmed], ['Shipped', app.value.msg_order_shipped], ['Delivered', app.value.msg_order_delivered]].map(([n, t]) => ({ n, text: renderMsg(t, s.value) })) : [])
const fbLink = computed(() => (app.value.facebook_page ? 'https://m.me/' + String(app.value.facebook_page).replace(/^https?:\/\/(www\.)?(facebook\.com|m\.me)\//, '') : ''))
</script>
<template>
  <div v-if="d">
    <div class="page-head"><h1>Order {{ s.invoice_no }} <span class="badge" :class="STATUS_CLASS[s.status]">{{ statusLabel(s.status) }}</span> <span v-if="s.is_preorder" class="badge warn">pre-order</span></h1>
      <div class="actions"><NuxtLink class="btn" :to="'/invoice/' + id">Invoice</NuxtLink><button v-if="editable" class="btn" @click="openEdit">Edit items</button><button v-if="live && s.due > 0.01" class="btn btn-primary" @click="openPay">+ Collect payment</button></div></div>
    <div v-if="live" class="card no-print"><h2>Status</h2>
      <div class="row" style="margin-bottom:8px"><span v-for="(st, i) in ORDER_FLOW" :key="st.status" class="badge" :class="i <= idx ? 'ok' : ''">{{ i + 1 }}. {{ st.label }}</span></div>
      <div class="row"><button v-if="next" class="btn btn-primary" @click="setStatus(next.status)">Mark as {{ next.label }} →</button>
        <select v-if="s.status !== 'delivered'" style="width:auto" @change="(e: any) => { if (e.target.value) setStatus(e.target.value); e.target.value = '' }"><option value="">Jump to…</option><option v-for="st in ORDER_FLOW.filter(x => x.status !== s.status)" :key="st.status" :value="st.status">{{ st.label }}</option></select>
        <button v-if="s.status !== 'delivered'" class="btn btn-danger" @click="openStop('cancelled')">Cancel order</button>
        <button v-if="['shipped', 'delivered'].includes(s.status)" class="btn btn-danger" @click="openStop('returned')">Mark Returned</button></div>
      <p class="muted" style="margin-bottom:0">Pending→Ready reserve stock. Shipped/Delivered take stock out. Cancel/Returned put it back.</p></div>
    <div class="grid g2">
      <div class="card"><h2>Customer</h2><div><NuxtLink v-if="s.customer_id && can('customers')" :to="'/customers/' + s.customer_id">{{ s.customer_name }}</NuxtLink><b v-else>{{ s.customer_name }}</b> · {{ s.customer_phone }}</div><div class="muted">{{ s.customer_address }}</div>
        <div>Channel: <b>{{ label(s.channel) }}</b> · Date: {{ fmtDate(s.date) }}</div>
        <div class="row no-print" style="margin-top:8px"><a v-if="s.customer_phone" class="btn btn-sm" :href="waLink(s.customer_phone)" target="_blank">WhatsApp</a><a v-if="fbLink" class="btn btn-sm" :href="fbLink" target="_blank">Messenger</a></div>
        <div v-if="s.customer_phone" class="no-print" style="margin-top:8px"><div class="muted" style="font-size:12px">Send notification (opens WhatsApp with message):</div><div class="row"><a v-for="m in msgs" :key="m.n" class="btn btn-sm" :href="waLink(s.customer_phone, m.text)" target="_blank">{{ m.n }}</a></div></div></div>
      <div class="card"><h2>Delivery</h2><div class="form-grid">
        <label class="f">Courier<select v-model="track.courier"><option value="">—</option><option v-for="c in courierList()" :key="c.name" :value="c.name">{{ c.name }}</option></select></label>
        <label class="f">Tracking number<input v-model="track.tracking_no"></label></div>
        <label class="f" style="margin-top:8px">Order notes<textarea v-model="track.notes" /></label>
        <div class="row" style="margin-top:6px"><button class="btn btn-primary btn-sm" @click="saveTrack">Save</button><a v-if="turl" :href="turl" target="_blank">Track parcel ↗</a></div></div>
    </div>
    <div class="grid g2"><div class="card"><h2>Items</h2><table class="tbl"><tbody><tr v-for="i in d.items" :key="i.id"><td>{{ i.name }} <span class="muted">{{ i.color }} {{ i.size }}</span></td><td class="r">{{ i.qty }} × {{ money(i.price) }}</td><td class="r">{{ money(i.qty * i.price) }}</td></tr></tbody></table>
      <div class="totals" style="margin-top:8px"><div><span>Subtotal</span><span>{{ money(s.subtotal) }}</span></div><div v-if="s.discount"><span>Discount</span><span>- {{ money(s.discount) }}</span></div><div><span>Delivery</span><span>{{ money(s.delivery_charge) }}</span></div><div v-if="s.tax"><span>Tax</span><span>{{ money(s.tax) }}</span></div><div class="big"><span>Total</span><span>{{ money(s.total) }}</span></div><div v-if="s.return_adj"><span>Returns/exchange</span><span>{{ money(s.return_adj) }}</span></div><div><span>Paid</span><span>{{ money(s.paid) }}</span></div><div><b>Due</b><b :class="{ bad: s.due > 0.01 }">{{ money(s.due) }}</b></div></div></div>
      <div class="card"><h2>Payments</h2><table class="tbl"><tbody><tr v-for="p in d.payments" :key="p.id"><td>{{ fmtDate(p.date) }}</td><td>{{ label(p.kind) }} · {{ label(p.method) }}</td><td class="r" :class="{ bad: p.amount < 0 }">{{ money(p.amount) }}</td></tr><tr v-if="!d.payments.length"><td class="empty">No payments yet</td></tr></tbody></table></div></div>
    <div class="card"><h2>Order history</h2><table class="tbl"><tbody><tr v-for="e in d.events" :key="e.id"><td class="nowrap">{{ fmtDateTime(e.at) }}</td><td><span class="badge" :class="STATUS_CLASS[e.status]">{{ statusLabel(e.status) }}</span></td><td>{{ e.note }}</td><td class="muted">{{ e.username }}</td></tr></tbody></table></div>
    <AppModal v-model="pay.show" title="Collect payment"><div class="form-grid"><label class="f">Amount<input v-model.number="pay.amount" type="number"></label><label class="f">Method<select v-model="pay.method"><option v-for="m in app.payment_methods" :key="m" :value="m">{{ label(m) }}</option></select></label><label class="f">Note<input v-model="pay.note"></label></div><br><button class="btn btn-primary" @click="doPay">Save payment</button></AppModal>
    <AppModal v-model="stop.show" :title="stop.status === 'cancelled' ? 'Cancel this order?' : 'Mark order as returned?'"><p>Stock will be put back. Paid so far: <b>{{ money(s.paid) }}</b>.</p>
      <label v-if="s.paid > 0" class="chk"><input v-model="stop.refund" type="checkbox"> Refund the paid amount to the customer</label>
      <label v-if="s.paid > 0 && stop.refund" class="f" style="margin-top:6px">Refund via<select v-model="stop.method"><option value="">Same method(s) as paid</option><option v-for="m in app.payment_methods" :key="m" :value="m">{{ label(m) }}</option></select></label>
      <br><button class="btn btn-danger" @click="doStop">Confirm</button></AppModal>
    <AppModal v-model="edit.show" title="Edit order items" wide><SellCart v-model="edit.items" :preorder="s.is_preorder === 1" />
      <div class="form-grid" style="margin-top:8px"><label class="f">Delivery charge<input v-model.number="edit.delivery_charge" type="number"></label><label class="f">Discount ({{ app.currency_symbol }})<input v-model.number="edit.discount" type="number"></label></div><br><button class="btn btn-primary" @click="doEdit">Save changes</button></AppModal>
  </div>
</template>
