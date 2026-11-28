<script setup lang="ts">
const app = useApp()
const items = ref<any[]>([]); const customer = reactive({ id: null as any, name: '', phone: '', address: '', save: false })
const discount = ref(0); const discountType = ref('amount'); const offerId = ref(''); const couponCode = ref(''); const couponDiscount = ref(0); const couponOk = ref('')
const delivery = ref(0); const addDelivery = ref(false); const campaign = ref(''); const notes = ref(''); const date = ref(todayStr())
const payments = reactive<any[]>([{ method: 'cash', amount: 0 }])
const offers = ref<any[]>([]); const campaigns = ref<any[]>([]); const busy = ref(false)
onMounted(async () => { offers.value = await api('/api/lookup/offers'); campaigns.value = await api('/api/lookup/campaigns') })
const subtotal = computed(() => items.value.reduce((a, i) => a + i.qty * i.price, 0))
const manual = computed(() => discountType.value === 'percent' ? subtotal.value * (Number(discount.value) || 0) / 100 : Number(discount.value) || 0)
const disc = computed(() => Math.min(subtotal.value, manual.value + couponDiscount.value))
const tax = computed(() => app.value.tax_enabled === '1' ? Math.round((subtotal.value - disc.value) * Number(app.value.tax_percent || 0)) / 100 : 0)
const total = computed(() => Math.max(0, subtotal.value - disc.value) + (Number(delivery.value) || 0) + tax.value)
watch(addDelivery, v => { delivery.value = v ? Number(app.value.default_delivery_charge || 0) : 0 })
function pickOffer() { const o = offers.value.find(x => String(x.id) === String(offerId.value)); if (!o) { discount.value = 0; return }; discountType.value = o.type === 'percent' ? 'percent' : 'amount'; discount.value = o.value }
async function applyCoupon(silent = false) {
  if (!couponCode.value.trim()) { couponDiscount.value = 0; couponOk.value = ''; return }
  try { const r = await api('/api/sales/coupon-check', { method: 'POST', body: { code: couponCode.value, subtotal: subtotal.value }, silent }); couponDiscount.value = r.discount; couponOk.value = r.code } catch { couponDiscount.value = 0; couponOk.value = '' }
}
watch(subtotal, () => { if (couponOk.value) applyCoupon(true) })
function removeCoupon() { couponCode.value = ''; couponDiscount.value = 0; couponOk.value = '' }
async function place() {
  if (!items.value.length) return toast('Cart is empty', 'err')
  busy.value = true
  try {
    const r = await api('/api/sales', { method: 'POST', body: { date: date.value, items: items.value.map(i => ({ variant_id: i.variant_id, qty: i.qty, price: i.price })), customer, discount: discount.value, discount_type: discountType.value, coupon_code: couponOk.value || null, delivery_charge: delivery.value, campaign_id: campaign.value || null, notes: notes.value, payments: payments.filter(p => Number(p.amount) > 0) } })
    toast('Sale ' + r.invoice_no + ' saved', 'ok'); navigateTo('/invoice/' + r.id)
  } catch {} finally { busy.value = false }
}
</script>
<template>
  <div>
    <div class="page-head"><h1>POS / New Sale</h1><label class="f">Date<input v-model="date" type="date"></label></div>
    <div class="grid" style="grid-template-columns:minmax(0,3fr) minmax(0,2fr);align-items:start">
      <div>
        <div class="card"><h2>Products</h2><SellCart v-model="items" /></div>
        <div class="card"><h2>Customer</h2><SellCustomerPicker :model-value="customer" /></div>
        <div class="card"><label class="f">Notes<textarea v-model="notes" /></label></div>
      </div>
      <div>
        <div class="card">
          <h2>Discount & charges</h2>
          <div class="form-grid">
            <label class="f">Discount<span class="row"><input v-model.number="discount" type="number" min="0" style="width:90px"><select v-model="discountType" style="width:auto"><option value="amount">{{ app.currency_symbol }}</option><option value="percent">%</option></select></span></label>
            <label class="f">Offer<select v-model="offerId" @change="pickOffer"><option value="">— none —</option><option v-for="o in offers" :key="o.id" :value="o.id">{{ o.name }} ({{ o.type === 'percent' ? o.value + '%' : money(o.value) }})</option></select></label>
            <label class="f">Coupon code<span class="row"><input v-model="couponCode" style="width:110px" :disabled="!!couponOk"><button v-if="!couponOk" class="btn btn-sm" @click="applyCoupon()">Apply</button><button v-else class="btn btn-sm" @click="removeCoupon">Remove</button></span></label>
            <label class="f">Delivery charge<span class="row"><input v-model.number="delivery" type="number" min="0" style="width:90px"><label class="chk"><input v-model="addDelivery" type="checkbox"> default</label></span></label>
            <label class="f">Campaign<select v-model="campaign"><option value="">— none —</option><option v-for="c in campaigns" :key="c.id" :value="c.id">{{ c.name }}</option></select></label>
          </div>
        </div>
        <div class="card">
          <div class="totals">
            <div><span>Subtotal</span><span>{{ money(subtotal) }}</span></div>
            <div v-if="disc"><span>Discount</span><span>- {{ money(disc) }}</span></div>
            <div v-if="Number(delivery)"><span>Delivery</span><span>{{ money(delivery) }}</span></div>
            <div v-if="tax"><span>{{ app.tax_name }} ({{ app.tax_percent }}%)</span><span>{{ money(tax) }}</span></div>
            <div class="big"><span>Total</span><span>{{ money(total) }}</span></div>
          </div>
        </div>
        <div class="card"><h2>Payment</h2><SellPayRows :model-value="payments" :total="total" /></div>
        <button class="btn btn-primary" style="width:100%;padding:12px;font-size:16px" :disabled="busy || !items.length" @click="place">Place sale & invoice</button>
      </div>
    </div>
  </div>
</template>
