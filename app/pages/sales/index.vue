<script setup lang="ts">
const app = useApp()
const f = reactive({ kind: '', status: '', from: monthStart(), to: todayStr(), q: '', pay: '', method: '' })
const rows = ref<any[]>([])
async function load() { rows.value = await api('/api/sales?' + qstr(f)) }
onMounted(load); watch(f, load)
const live = computed(() => rows.value.filter(r => !['cancelled', 'returned'].includes(r.status)))
const tot = computed(() => ({ total: live.value.reduce((a, r) => a + r.total + r.return_adj, 0), paid: live.value.reduce((a, r) => a + r.paid, 0), due: live.value.reduce((a, r) => a + r.due, 0) }))
const exportRows = computed(() => rows.value.map(r => ({ ...r, date: fmtDate(r.date) })))
const link = (r: any) => (r.kind === 'order' && can('orders') ? '/orders/' : '/sales/') + r.id
</script>
<template>
  <div>
    <div class="page-head"><h1>Sales History</h1><div class="actions"><ExportBar :rows="exportRows" :cols="saleCols" filename="sales" /><NuxtLink class="btn btn-primary" to="/pos">+ New sale</NuxtLink></div></div>
    <div class="filters no-print">
      <label class="f">From<input v-model="f.from" type="date"></label><label class="f">To<input v-model="f.to" type="date"></label>
      <label class="f">Type<select v-model="f.kind"><option value="">All</option><option value="pos">POS sale</option><option value="order">Order</option></select></label>
      <label class="f">Status<select v-model="f.status"><option value="">All</option><option v-for="s in ['pending','confirmed','processing','ready','shipped','delivered','cancelled','returned']" :key="s" :value="s">{{ statusLabel(s) }}</option></select></label>
      <label class="f">Payment<select v-model="f.pay"><option value="">All</option><option value="paid">Paid</option><option value="partial">Partial</option><option value="unpaid">Unpaid</option></select></label>
      <label class="f">Method<select v-model="f.method"><option value="">All</option><option v-for="m in app.payment_methods" :key="m" :value="m">{{ label(m) }}</option></select></label>
      <label class="f">Search<input v-model="f.q" placeholder="invoice / customer / phone"></label>
    </div>
    <div class="tbl-wrap"><table class="tbl">
      <thead><tr><th>Invoice</th><th>Date</th><th>Customer</th><th>Status</th><th>Payment</th><th>Methods</th><th class="r">Total</th><th class="r">Paid</th><th class="r">Due</th></tr></thead>
      <tbody>
        <tr v-for="r in rows" :key="r.id"><td><NuxtLink :to="link(r)">{{ r.invoice_no }}</NuxtLink> <span v-if="r.kind === 'order'" class="badge">{{ r.channel }}</span></td><td>{{ fmtDate(r.date) }}</td><td>{{ r.customer_name || 'Walk-in' }}<div class="muted">{{ r.customer_phone }}</div></td>
          <td><span class="badge" :class="STATUS_CLASS[r.status]">{{ statusLabel(r.status) }}</span></td><td><span v-if="payState(r)" class="badge" :class="payClass(payState(r))">{{ payState(r) }}</span></td><td>{{ r.methods }}</td>
          <td class="r">{{ money(r.total + r.return_adj) }}</td><td class="r">{{ money(r.paid) }}</td><td class="r" :class="{ bad: r.due > 0.01 }">{{ money(r.due) }}</td></tr>
        <tr v-if="!rows.length"><td colspan="9" class="empty">No sales found</td></tr>
      </tbody>
      <tfoot v-if="rows.length"><tr><td colspan="6">{{ live.length }} active sales (cancelled/returned excluded)</td><td class="r">{{ money(tot.total) }}</td><td class="r">{{ money(tot.paid) }}</td><td class="r">{{ money(tot.due) }}</td></tr></tfoot>
    </table></div>
  </div>
</template>
