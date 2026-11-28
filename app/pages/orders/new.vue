<script setup lang="ts">
const app = useApp()
const items = ref<any[]>([]); const customer = reactive({ id: null as any, name: '', phone: '', address: '', save: true })
const f = reactive({ channel: 'facebook', is_preorder: false, date: todayStr(), delivery_charge: Number(app.value.default_delivery_charge || 0), discount: 0, discount_type: 'amount', courier: '', campaign_id: '', notes: '' })
const payments = reactive<any[]>([{ method: 'bkash', amount: 0 }]); const campaigns = ref<any[]>([]); const busy = ref(false)
onMounted(async () => { campaigns.value = await api('/api/lookup/campaigns') })
const subtotal = computed(() => items.value.reduce((a, i) => a + i.qty * i.price, 0))
const disc = computed(() => Math.min(subtotal.value, f.discount_type === 'percent' ? subtotal.value * (Number(f.discount) || 0) / 100 : Number(f.discount) || 0))
const tax = computed(() => app.value.tax_enabled === '1' ? Math.round((subtotal.value - disc.value) * Number(app.value.tax_percent || 0)) / 100 : 0)
const total = computed(() => Math.max(0, subtotal.value - disc.value) + (Number(f.delivery_charge) || 0) + tax.value)
async function save() {
  if (!items.value.length) return toast('Add at least one product', 'err')
  if (!customer.name && !customer.phone && !customer.id) return toast('Enter customer name or phone', 'err')
  busy.value = true
  try {
    const r = await api('/api/orders', { method: 'POST', body: { ...f, campaign_id: f.campaign_id || null, items: items.value.map(i => ({ variant_id: i.variant_id, qty: i.qty, price: i.price })), customer, payments: payments.filter(p => Number(p.amount) > 0) } })
    toast('Order ' + r.invoice_no + ' created', 'ok'); navigateTo('/orders/' + r.id)
  } catch {} finally { busy.value = false }
}
</script>
<template>
  <div>
    <div class="page-head"><h1>New Order</h1></div>
    <div class="grid" style="grid-template-columns:minmax(0,3fr) minmax(0,2fr);align-items:start">
      <div>
        <div class="card"><h2>Order info</h2><div class="form-grid">
          <label class="f">Channel<select v-model="f.channel"><option v-for="c in CHANNELS" :key="c[0]" :value="c[0]">{{ c[1] }}</option></select></label>
          <label class="f">Order date<input v-model="f.date" type="date"></label>
          <label class="f">Campaign<select v-model="f.campaign_id"><option value="">— none —</option><option v-for="c in campaigns" :key="c.id" :value="c.id">{{ c.name }}</option></select></label>
          <label class="f">Courier<select v-model="f.courier"><option value="">— later —</option><option v-for="c in courierList()" :key="c.name" :value="c.name">{{ c.name }}</option></select></label></div>
          <label class="chk" style="margin-top:8px"><input v-model="f.is_preorder" type="checkbox"> Pre-order (allow more than available stock)</label></div>
        <div class="card"><h2>Products</h2><SellCart v-model="items" :preorder="f.is_preorder" /></div>
        <div class="card"><h2>Customer</h2><SellCustomerPicker :model-value="customer" :save-default="true" /></div>
        <div class="card"><label class="f">Order notes<textarea v-model="f.notes" /></label></div>
      </div>
      <div>
        <div class="card"><div class="form-grid"><label class="f">Delivery charge<input v-model.number="f.delivery_charge" type="number" min="0"></label>
          <label class="f">Discount<span class="row"><input v-model.number="f.discount" type="number" min="0" style="width:90px"><select v-model="f.discount_type" style="width:auto"><option value="amount">{{ app.currency_symbol }}</option><option value="percent">%</option></select></span></label></div>
          <div class="totals" style="margin-top:10px"><div><span>Subtotal</span><span>{{ money(subtotal) }}</span></div><div v-if="disc"><span>Discount</span><span>- {{ money(disc) }}</span></div><div><span>Delivery</span><span>{{ money(f.delivery_charge) }}</span></div><div v-if="tax"><span>{{ app.tax_name }}</span><span>{{ money(tax) }}</span></div><div class="big"><span>Total</span><span>{{ money(total) }}</span></div></div></div>
        <div class="card"><h2>Advance payment</h2><SellPayRows :model-value="payments" :total="total" kind-label="Advance" /></div>
        <button class="btn btn-primary" style="width:100%;padding:12px" :disabled="busy" @click="save">Create order</button>
      </div>
    </div>
  </div>
</template>
