<script setup lang="ts">
definePageMeta({ layout: 'blank' })
const route = useRoute(); const app = useApp()
const d = ref<any>(null)
onMounted(async () => { d.value = await api('/api/invoice/' + route.params.id) })
const thermal = computed(() => app.value.invoice_paper === 'thermal')
useHead(() => ({ style: [{ innerHTML: thermal.value ? '@page{size:80mm auto;margin:3mm}' : '@page{size:A4;margin:12mm}' }] }))
const s = computed(() => d.value?.sale)
const shareText = computed(() => s.value ? `Invoice ${s.value.invoice_no} - ${app.value.business_name}\nTotal: ${money(s.value.total)}\nPaid: ${money(s.value.paid)}\nDue: ${money(s.value.due)}` : '')
const back = computed(() => (s.value?.kind === 'order' ? '/orders/' : '/sales/') + route.params.id)
</script>
<template>
  <div v-if="d" style="background:#e5e7eb;min-height:100vh;padding:12px">
    <div class="no-print row" style="max-width:820px;margin:0 auto 10px">
      <button class="btn btn-primary" @click="print()">Print invoice</button>
      <button class="btn" @click="print()">Download PDF</button><span class="muted">(in the print window choose “Save as PDF”)</span>
      <NuxtLink class="btn" to="/pos">New sale</NuxtLink><NuxtLink class="btn" :to="back">View details</NuxtLink>
      <a v-if="s.customer_phone" class="btn" :href="waLink(s.customer_phone, shareText)" target="_blank">WhatsApp</a>
    </div>
    <div class="inv" :class="{ thermal }">
      <div class="center">
        <img v-if="app.invoice_show_logo === '1' && app.business_logo" :src="app.business_logo" style="max-height:60px;margin-bottom:4px">
        <h2 style="margin:0;font-size:20px">{{ app.business_name }}</h2>
        <div v-if="app.business_address">{{ app.business_address }}</div>
        <div v-if="app.business_phone || app.business_email">{{ app.business_phone }} {{ app.business_email }}</div>
        <div v-if="app.invoice_header" class="muted">{{ app.invoice_header }}</div>
      </div>
      <hr>
      <div class="meta">
        <div><b>Invoice:</b> {{ s.invoice_no }}<br><b>Date:</b> {{ fmtDate(s.date) }}<br><span v-if="s.kind === 'order'"><b>Status:</b> {{ statusLabel(s.status) }}<br></span><span v-if="s.courier"><b>Courier:</b> {{ s.courier }} {{ s.tracking_no }}</span></div>
        <div class="rt"><b>{{ s.customer_name || 'Walk-in customer' }}</b><br>{{ s.customer_phone }}<br>{{ s.customer_address }}</div>
      </div>
      <table class="it"><thead><tr><th>Item</th><th class="r">Qty</th><th class="r">Price</th><th class="r">Amount</th></tr></thead>
        <tbody><tr v-for="i in d.items" :key="i.id"><td>{{ i.name }}<span class="muted"> {{ i.color }} {{ i.size ? '/ ' + i.size : '' }}</span></td><td class="r">{{ i.qty }}</td><td class="r">{{ money(i.price) }}</td><td class="r">{{ money(i.qty * i.price) }}</td></tr></tbody></table>
      <div class="totals" style="margin-top:8px">
        <div><span>Subtotal</span><span>{{ money(s.subtotal) }}</span></div>
        <div v-if="s.discount"><span>Discount<span v-if="s.coupon_code"> ({{ s.coupon_code }})</span></span><span>- {{ money(s.discount) }}</span></div>
        <div v-if="s.delivery_charge"><span>Delivery</span><span>{{ money(s.delivery_charge) }}</span></div>
        <div v-if="s.tax"><span>{{ app.tax_name }}</span><span>{{ money(s.tax) }}</span></div>
        <div class="big"><span>Total</span><span>{{ money(s.total) }}</span></div>
        <div v-if="s.return_adj"><span>Returns / exchange</span><span>{{ money(s.return_adj) }}</span></div>
        <div v-for="p in d.payments" :key="p.id"><span>{{ p.amount < 0 ? 'Refund' : 'Paid' }} ({{ label(p.method) }}) <span class="muted">{{ fmtDate(p.date) }}</span></span><span>{{ money(p.amount) }}</span></div>
        <div><b>Due</b><b :class="s.due > 0.01 ? 'bad' : ''">{{ money(s.due) }}</b></div>
      </div>
      <hr><div class="center muted">{{ app.invoice_footer }}</div>
    </div>
  </div>
</template>
<script lang="ts">
export default { methods: { print() { window.print() } } }
</script>
<style>
.inv { background:#fff; max-width:820px; margin:0 auto; padding:24px; font-size:13px; }
.inv.thermal { max-width:80mm; padding:6px; font-size:11px; }
.inv .center { text-align:center; } .inv hr { border:0; border-top:1px dashed #999; margin:10px 0; }
.inv .meta { display:flex; justify-content:space-between; gap:10px; margin-bottom:10px; } .inv .rt { text-align:right; }
.inv table.it { width:100%; border-collapse:collapse; } .inv .it th, .inv .it td { padding:4px; border-bottom:1px solid #ddd; text-align:left; } .inv .it .r { text-align:right; }
.inv .totals { width:300px; } .inv.thermal .totals { width:100%; }
@media print { .inv { max-width:none; padding:0; } body, div { background:#fff !important; } }
</style>
