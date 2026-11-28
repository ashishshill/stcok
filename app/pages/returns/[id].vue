<script setup lang="ts">
const id = useRoute().params.id; const r = ref<any>(null)
onMounted(async () => { r.value = await api('/api/returns/' + id) })
</script>
<template>
  <div v-if="r">
    <div class="page-head"><h1>{{ label(r.kind) }} #{{ r.id }}</h1><div class="actions"><button class="btn no-print" @click="print()">Print</button><NuxtLink class="btn" :to="'/sales/' + r.sale_id">Open sale {{ r.invoice_no }}</NuxtLink></div></div>
    <div class="card"><div>Date: {{ fmtDate(r.date) }} · Sale: {{ r.invoice_no }} · Customer: {{ r.customer_name }} {{ r.customer_phone }}</div><div>Reason: {{ r.reason || '-' }}</div><div v-if="r.note">Note: {{ r.note }}</div>
      <div>Revenue adjustment: <b>{{ money(r.adjustment) }}</b> · Refund: <b>{{ money(r.refund_amount) }}</b> {{ r.refund_method ? '(' + label(r.refund_method) + ')' : '' }}</div></div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Direction</th><th>Product</th><th>Color</th><th>Size</th><th class="r">Qty</th><th class="r">Price</th><th>Condition</th></tr></thead>
      <tbody><tr v-for="i in r.items" :key="i.id"><td>{{ i.direction === 'in' ? 'Returned by customer' : 'Given to customer' }}</td><td>{{ i.name }}</td><td>{{ i.color }}</td><td>{{ i.size }}</td><td class="r">{{ i.qty }}</td><td class="r">{{ money(i.price) }}</td><td><span v-if="i.direction === 'in'" class="badge" :class="i.condition === 'damaged' ? 'bad' : 'ok'">{{ i.condition === 'damaged' ? 'Damaged' : 'Restocked' }}</span></td></tr></tbody></table></div>
  </div>
</template>
<script lang="ts">
export default { methods: { print() { window.print() } } }
</script>
