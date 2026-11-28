<script setup lang="ts">
const f = reactive({ kind: '', from: '', to: '', q: '' }); const rows = ref<any[]>([])
async function load() { rows.value = await api('/api/returns?' + qstr(f)) }
onMounted(load); watch(f, load)
const cols: Col[] = [{ key: 'id', label: '#' }, { key: 'date', label: 'Date' }, { key: 'kind', label: 'Type' }, { key: 'invoice_no', label: 'Invoice' }, { key: 'customer_name', label: 'Customer' }, { key: 'reason', label: 'Reason' }, { key: 'qty_in', label: 'Qty returned' }, { key: 'qty_out', label: 'Qty given' }, { key: 'adjustment', label: 'Adjustment' }, { key: 'refund_amount', label: 'Refund' }]
const erows = computed(() => rows.value.map(r => ({ ...r, date: fmtDate(r.date) })))
</script>
<template>
  <div>
    <div class="page-head"><h1>Returns & Exchange</h1><div class="actions"><ExportBar :rows="erows" :cols="cols" filename="returns" /><NuxtLink class="btn btn-primary" to="/returns/new">+ New return / exchange</NuxtLink></div></div>
    <div class="filters no-print"><label class="f">Type<select v-model="f.kind"><option value="">All</option><option value="return">Returns</option><option value="exchange">All exchanges</option><option value="size_exchange">Size exchange</option><option value="color_exchange">Color exchange</option><option value="product_exchange">Product exchange</option></select></label>
      <label class="f">From<input v-model="f.from" type="date"></label><label class="f">To<input v-model="f.to" type="date"></label><label class="f">Search<input v-model="f.q" placeholder="invoice / customer / reason"></label></div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>#</th><th>Date</th><th>Type</th><th>Invoice</th><th>Customer</th><th>Reason</th><th class="r">In</th><th class="r">Out</th><th class="r">Adjustment</th><th class="r">Refund</th></tr></thead>
      <tbody><tr v-for="r in rows" :key="r.id"><td><NuxtLink :to="'/returns/' + r.id">#{{ r.id }}</NuxtLink></td><td>{{ fmtDate(r.date) }}</td><td>{{ label(r.kind) }} <span v-if="r.damaged_lines" class="badge bad">damaged</span></td><td>{{ r.invoice_no }}</td><td>{{ r.customer_name }}</td><td>{{ r.reason }}</td><td class="r">{{ r.qty_in }}</td><td class="r">{{ r.qty_out || '' }}</td><td class="r">{{ money(r.adjustment) }}</td><td class="r">{{ money(r.refund_amount) }}</td></tr>
        <tr v-if="!rows.length"><td colspan="10" class="empty">No returns or exchanges yet</td></tr></tbody></table></div>
  </div>
</template>
