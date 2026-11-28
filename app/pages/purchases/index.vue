<script setup lang="ts">
const f = reactive({ q: '', supplier_id: '', from: '', to: '', due: '' })
const data = ref<any>({ rows: [], totals: { total: 0, paid: 0, due: 0, returns: 0 } }); const suppliers = ref<any[]>([])
const tab = ref('history'); const rep = ref<any>(null)
async function load() { data.value = await api('/api/purchases?' + qstr(f)); if (tab.value === 'report') loadRep() }
async function loadRep() { rep.value = await api('/api/purchases/report?' + qstr({ from: f.from, to: f.to })) }
onMounted(async () => { suppliers.value = await api('/api/lookup/suppliers'); load() })
let t: any; watch(f, () => { clearTimeout(t); t = setTimeout(load, 250) })
watch(tab, (v) => { if (v === 'report') loadRep() })
const COLS: Col[] = [{ key: 'invoice_no', label: 'Invoice' }, { key: 'date', label: 'Date' }, { key: 'supplier_name', label: 'Supplier' }, { key: 'qty', label: 'Qty' }, { key: 'total', label: 'Total' }, { key: 'return_amount', label: 'Returns' }, { key: 'paid', label: 'Paid' }, { key: 'due', label: 'Due' }]
</script>
<template>
  <div>
    <div class="page-head"><h1>Purchases</h1><NuxtLink class="btn btn-primary" to="/purchases/new">+ New Purchase</NuxtLink></div>
    <div class="tabs no-print"><button :class="{ on: tab === 'history' }" @click="tab = 'history'">Purchase History</button><button :class="{ on: tab === 'report' }" @click="tab = 'report'">Purchase Report</button></div>
    <div class="filters no-print">
      <label v-if="tab === 'history'" class="f">Search<input v-model="f.q" placeholder="Invoice / supplier"></label>
      <label v-if="tab === 'history'" class="f">Supplier<select v-model="f.supplier_id"><option value="">All</option><option v-for="s in suppliers" :key="s.id" :value="s.id">{{ s.name }}</option></select></label>
      <label class="f">From<input v-model="f.from" type="date"></label><label class="f">To<input v-model="f.to" type="date"></label>
      <label v-if="tab === 'history'" class="chk"><input v-model="f.due" type="checkbox" true-value="1" false-value=""> With due only</label>
      <ExportBar v-if="tab === 'history'" :rows="data.rows" :cols="COLS" filename="purchases" />
    </div>
    <template v-if="tab === 'history'">
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Invoice</th><th>Date</th><th>Supplier</th><th class="r">Qty</th><th class="r">Total</th><th class="r">Returns</th><th class="r">Paid</th><th class="r">Due</th></tr></thead>
        <tbody><tr v-for="p in data.rows" :key="p.id"><td><NuxtLink :to="`/purchases/${p.id}`">{{ p.invoice_no }}</NuxtLink></td><td>{{ fmtDate(p.date) }}</td><td>{{ p.supplier_name }}</td><td class="r">{{ p.qty }}</td><td class="r">{{ money(p.total) }}</td><td class="r">{{ money(p.return_amount) }}</td><td class="r">{{ money(p.paid) }}</td><td class="r" :class="{ bad: p.due > 0.005 }">{{ money(p.due) }}</td></tr>
          <tr v-if="!data.rows.length"><td colspan="8" class="empty">No purchases.</td></tr></tbody>
        <tfoot><tr><td colspan="4">Totals</td><td class="r">{{ money(data.totals.total) }}</td><td class="r">{{ money(data.totals.returns) }}</td><td class="r">{{ money(data.totals.paid) }}</td><td class="r">{{ money(data.totals.due) }}</td></tr></tfoot></table></div>
    </template>
    <template v-else-if="rep">
      <div class="grid g4" style="margin-bottom:12px"><StatCard label="Purchases" :value="rep.totals.purchases" /><StatCard label="Total purchased" :value="money(rep.totals.total)" :sub="'Shipping ' + money(rep.totals.shipping) + ' · Other ' + money(rep.totals.additional)" /><StatCard label="Paid" :value="money(rep.totals.paid)" /><StatCard label="Due" :value="money(rep.totals.due)" tone="bad" /></div>
      <div class="spread"><h2>By supplier</h2><ExportBar :rows="rep.bySupplier" :cols="[{ key: 'supplier', label: 'Supplier' }, { key: 'purchases', label: 'Purchases' }, { key: 'total', label: 'Total' }, { key: 'returns', label: 'Returns' }, { key: 'paid', label: 'Paid' }, { key: 'due', label: 'Due' }]" filename="purchase-by-supplier" /></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Supplier</th><th class="r">Purchases</th><th class="r">Total</th><th class="r">Returns</th><th class="r">Paid</th><th class="r">Due</th></tr></thead><tbody><tr v-for="s in rep.bySupplier" :key="s.supplier"><td>{{ s.supplier }}</td><td class="r">{{ s.purchases }}</td><td class="r">{{ money(s.total) }}</td><td class="r">{{ money(s.returns) }}</td><td class="r">{{ money(s.paid) }}</td><td class="r">{{ money(s.due) }}</td></tr></tbody></table></div>
      <div class="spread"><h2>By product</h2><ExportBar :rows="rep.byProduct" :cols="[{ key: 'name', label: 'Product' }, { key: 'qty', label: 'Qty' }, { key: 'amount', label: 'Amount' }, { key: 'landed_amount', label: 'Landed cost' }]" filename="purchase-by-product" /></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Product</th><th class="r">Qty</th><th class="r">Amount</th><th class="r">Landed cost</th></tr></thead><tbody><tr v-for="s in rep.byProduct" :key="s.name"><td>{{ s.name }}</td><td class="r">{{ s.qty }}</td><td class="r">{{ money(s.amount) }}</td><td class="r">{{ money(s.landed_amount) }}</td></tr></tbody></table></div>
    </template>
  </div>
</template>
