<script setup lang="ts">
const f = reactive({ status: '', channel: '', preorder: '', from: '', to: '', q: '' })
const rows = ref<any[]>([]); const counts = ref<Record<string, number>>({})
async function load() { rows.value = await api('/api/orders?' + qstr(f)); const c = await api('/api/orders/counts'); counts.value = Object.fromEntries(c.map((x: any) => [x.status, x.n])) }
onMounted(load); watch(f, load)
const allStatus = ['pending', 'confirmed', 'processing', 'ready', 'shipped', 'delivered', 'cancelled', 'returned']
const exportRows = computed(() => rows.value.map(r => ({ ...r, date: fmtDate(r.date) })))
</script>
<template>
  <div>
    <div class="page-head"><h1>Orders</h1><div class="actions"><ExportBar :rows="exportRows" :cols="saleCols" filename="orders" /><NuxtLink class="btn btn-primary" to="/orders/new">+ New order</NuxtLink></div></div>
    <div class="tabs no-print"><button :class="{ on: !f.status }" @click="f.status = ''">All</button><button v-for="s in allStatus" :key="s" :class="{ on: f.status === s }" @click="f.status = s">{{ statusLabel(s) }} <span class="badge">{{ counts[s] || 0 }}</span></button></div>
    <div class="filters no-print">
      <label class="f">Channel<select v-model="f.channel"><option value="">All</option><option v-for="c in CHANNELS" :key="c[0]" :value="c[0]">{{ c[1] }}</option></select></label>
      <label class="f">From<input v-model="f.from" type="date"></label><label class="f">To<input v-model="f.to" type="date"></label>
      <label class="chk"><input v-model="f.preorder" type="checkbox" true-value="1" false-value=""> Pre-orders only</label>
      <label class="f">Search<input v-model="f.q" placeholder="order / customer / phone / tracking"></label>
    </div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Order</th><th>Date</th><th>Customer</th><th>Channel</th><th>Status</th><th>Courier / tracking</th><th class="r">Total</th><th class="r">Due</th></tr></thead>
      <tbody>
        <tr v-for="r in rows" :key="r.id"><td><NuxtLink :to="'/orders/' + r.id">{{ r.invoice_no }}</NuxtLink> <span v-if="r.is_preorder" class="badge warn">pre-order</span></td><td>{{ fmtDate(r.date) }}</td><td>{{ r.customer_name || '-' }}<div class="muted">{{ r.customer_phone }}</div></td><td>{{ label(r.channel) }}</td>
          <td><span class="badge" :class="STATUS_CLASS[r.status]">{{ statusLabel(r.status) }}</span></td><td>{{ r.courier }} {{ r.tracking_no }}</td><td class="r">{{ money(r.total + r.return_adj) }}</td><td class="r" :class="{ bad: r.due > 0.01 }">{{ money(r.due) }}</td></tr>
        <tr v-if="!rows.length"><td colspan="8" class="empty">No orders</td></tr>
      </tbody></table></div>
  </div>
</template>
