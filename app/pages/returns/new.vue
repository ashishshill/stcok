<script setup lang="ts">
const route = useRoute(); const app = useApp()
const q = ref(''); const found = ref<any[]>([]); const sale = ref<any>(null); const lines = ref<any[]>([]); const outs = ref<any[]>([])
const f = reactive({ kind: 'return', reason: RETURN_REASONS[0], reasonText: '', note: '', date: todayStr(), refund_amount: 0, refund_method: 'cash', collect_amount: 0, collect_method: 'cash' })
async function search() { found.value = await api('/api/returns/sale-search?q=' + encodeURIComponent(q.value)) }
async function pickSale(id: any) {
  const r = await api('/api/returns/sale/' + id); sale.value = r.sale
  lines.value = r.items.map((i: any) => ({ ...i, left: i.sold - i.returned, qty: 0, condition: 'restock' })); outs.value = []; found.value = []
}
onMounted(() => { if (route.query.sale) pickSale(route.query.sale) })
const addOut = (v: any) => { const ex = outs.value.find(o => o.variant_id === v.variant_id); if (ex) ex.qty++; else outs.value.push({ variant_id: v.variant_id, name: v.name, color: v.color, size: v.size, qty: 1, price: v.price, available: v.available }) }
const inValue = computed(() => lines.value.reduce((a, l) => a + l.qty * l.price, 0))
const outValue = computed(() => outs.value.reduce((a, o) => a + o.qty * o.price, 0))
const diff = computed(() => outValue.value - inValue.value) // >0 customer pays, <0 we owe
watch([diff, () => f.kind], () => { f.refund_amount = diff.value < 0 ? Math.min(-diff.value, Math.max(0, sale.value?.paid || 0)) : 0; f.collect_amount = diff.value > 0 ? diff.value : 0 })
const busy = ref(false)
async function save() {
  busy.value = true
  try {
    const r = await api('/api/returns', { method: 'POST', body: { sale_id: sale.value.id, kind: f.kind, reason: f.reason === 'Other' ? (f.reasonText || 'Other') : f.reason, note: f.note, date: f.date,
      items_in: lines.value.filter(l => l.qty > 0).map(l => ({ variant_id: l.variant_id, qty: l.qty, condition: l.condition })), items_out: f.kind === 'return' ? [] : outs.value.map(o => ({ variant_id: o.variant_id, qty: o.qty, price: o.price })),
      refund_amount: f.refund_amount, refund_method: f.refund_method, collect_amount: f.collect_amount, collect_method: f.collect_method } })
    toast('Saved', 'ok'); navigateTo('/returns/' + r.id)
  } catch {} finally { busy.value = false }
}
</script>
<template>
  <div>
    <div class="page-head"><h1>New Return / Exchange</h1></div>
    <div v-if="!sale" class="card"><h2>Find the sale</h2><div class="row"><input v-model="q" placeholder="invoice no / customer name / phone" style="width:320px" @keydown.enter="search"><button class="btn btn-primary" @click="search">Search</button></div>
      <table v-if="found.length" class="tbl" style="margin-top:8px"><tbody><tr v-for="s in found" :key="s.id"><td>{{ s.invoice_no }}</td><td>{{ fmtDate(s.date) }}</td><td>{{ s.customer_name }} {{ s.customer_phone }}</td><td class="r">{{ money(s.total) }}</td><td><button class="btn btn-sm btn-primary" @click="pickSale(s.id)">Select</button></td></tr></tbody></table></div>
    <template v-else>
      <div class="card spread"><div>Sale <b>{{ sale.invoice_no }}</b> · {{ fmtDate(sale.date) }} · {{ sale.customer_name || 'Walk-in' }} · Total {{ money(sale.total) }} · Paid {{ money(sale.paid) }}</div><button class="btn btn-sm" @click="sale = null">Change</button></div>
      <div class="card"><h2>Type</h2><div class="row"><label v-for="k in [['return','Return (refund)'],['size_exchange','Size exchange'],['color_exchange','Color exchange'],['product_exchange','Product exchange']]" :key="k[0]" class="chk"><input v-model="f.kind" type="radio" :value="k[0]"> {{ k[1] }}</label></div></div>
      <div class="card"><h2>Items coming back</h2><table class="tbl"><thead><tr><th>Product</th><th>Color / size</th><th class="r">Sold</th><th class="r">Can return</th><th>Return qty</th><th>Condition</th></tr></thead>
        <tbody><tr v-for="l in lines" :key="l.variant_id"><td>{{ l.name }}</td><td>{{ l.color }} {{ l.size }}</td><td class="r">{{ l.sold }}</td><td class="r">{{ l.left }}</td><td><input v-model.number="l.qty" type="number" min="0" :max="l.left" style="width:70px" :disabled="!l.left"></td>
          <td><select v-model="l.condition"><option value="restock">Good – restock</option><option value="damaged">Damaged – do not restock</option></select></td></tr></tbody></table></div>
      <div v-if="f.kind !== 'return'" class="card"><h2>Replacement items (given to customer)</h2><ProductPicker placeholder="Search replacement product / size / color" @pick="addOut" />
        <table v-if="outs.length" class="tbl" style="margin-top:8px"><tbody><tr v-for="(o, i) in outs" :key="o.variant_id"><td>{{ o.name }} {{ o.color }} {{ o.size }} <span class="muted">stock {{ o.available }}</span></td><td><input v-model.number="o.qty" type="number" min="1" style="width:70px"></td><td><input v-model.number="o.price" type="number" style="width:100px"></td><td class="r">{{ money(o.qty * o.price) }}</td><td><button class="btn btn-sm btn-danger" @click="outs.splice(i, 1)">✕</button></td></tr></tbody></table></div>
      <div class="grid g2"><div class="card"><h2>Reason & notes</h2><div class="form-grid"><label class="f">Reason<select v-model="f.reason"><option v-for="r in RETURN_REASONS" :key="r">{{ r }}</option></select></label><label v-if="f.reason === 'Other'" class="f">Describe<input v-model="f.reasonText"></label><label class="f">Date<input v-model="f.date" type="date"></label></div><label class="f">Note<textarea v-model="f.note" /></label></div>
        <div class="card"><h2>Money</h2><div class="totals" style="margin-left:0"><div><span>Value returned</span><span>{{ money(inValue) }}</span></div><div v-if="f.kind !== 'return'"><span>Value of replacement</span><span>{{ money(outValue) }}</span></div>
          <div class="big"><span>{{ diff > 0 ? 'Customer pays' : 'Owed to customer' }}</span><span>{{ money(Math.abs(diff)) }}</span></div></div>
          <div class="form-grid" style="margin-top:8px"><template v-if="diff <= 0"><label class="f">Refund now<input v-model.number="f.refund_amount" type="number" min="0"></label><label class="f">Refund via<select v-model="f.refund_method"><option v-for="m in app.payment_methods" :key="m" :value="m">{{ label(m) }}</option></select></label></template>
            <template v-else><label class="f">Collect now<input v-model.number="f.collect_amount" type="number" min="0"></label><label class="f">Paid via<select v-model="f.collect_method"><option v-for="m in app.payment_methods" :key="m" :value="m">{{ label(m) }}</option></select></label></template></div>
          <p class="muted">Anything not refunded/collected stays in the customer's balance. Paid on sale: {{ money(sale.paid) }}.</p></div></div>
      <button class="btn btn-primary" :disabled="busy || !lines.some(l => l.qty > 0)" @click="save">Save {{ f.kind === 'return' ? 'return' : 'exchange' }}</button>
    </template>
  </div>
</template>
