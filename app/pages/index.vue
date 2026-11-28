<script setup lang="ts">
const d = ref<any>(null)
onMounted(async () => { d.value = await api('/api/dashboard/summary') })
const maxCh = computed(() => Math.max(1, ...(d.value?.by_channel || []).map((x: any) => x.total)))
</script>
<template>
  <div v-if="d">
    <div class="page-head"><h1>Dashboard</h1><span class="muted">{{ fmtDate(todayStr()) }}</span></div>
    <div class="grid g-auto" style="margin-bottom:14px">
      <StatCard label="Total Sales" :value="money(d.total_sales)" :sub="d.total_sales_count + ' sales'" />
      <StatCard label="Today's Sales" :value="money(d.today_sales)" :sub="d.today_count + ' sales'" />
      <StatCard label="Monthly Sales" :value="money(d.month_sales)" :sub="d.month_count + ' sales this month'" />
      <StatCard label="Total Revenue" :value="money(d.revenue)" sub="after returns, excl. tax" />
      <StatCard label="Total Profit" :value="money(d.profit)" sub="net, after expenses & losses" :tone="d.profit < 0 ? 'bad' : 'ok'" />
      <StatCard label="Total Expenses" :value="money(d.expenses)" />
      <StatCard label="Current Stock Value" :value="money(d.stock_value)" sub="at purchase price" />
      <StatCard label="Total Products" :value="d.products" />
      <NuxtLink v-if="can('inventory')" to="/inventory" style="color:inherit;text-decoration:none"><StatCard label="Low Stock Alerts" :value="d.low_stock_count" sub="variants at/below threshold" :tone="d.low_stock_count ? 'bad' : ''" /></NuxtLink>
      <StatCard v-else label="Low Stock Alerts" :value="d.low_stock_count" :tone="d.low_stock_count ? 'bad' : ''" />
      <NuxtLink v-if="can('orders')" to="/orders" style="color:inherit;text-decoration:none"><StatCard label="Pending Orders" :value="d.pending_orders" sub="not yet delivered" /></NuxtLink>
      <StatCard v-else label="Pending Orders" :value="d.pending_orders" />
      <StatCard label="Pending Payments" :value="money(d.pending_payments)" sub="customer dues" :tone="d.pending_payments ? 'bad' : ''" />
    </div>
    <div class="grid g2">
      <div class="card"><h2>Daily sales (last 30 days)</h2><BarChart :items="d.daily" /></div>
      <div class="card"><h2>Monthly sales (last 12 months)</h2><BarChart :items="d.monthly" color="#15803d" /></div>
    </div>
    <div class="grid g2">
      <div class="card"><h2>Low stock alerts</h2>
        <div v-if="!d.low_stock.length" class="muted">Nothing is low on stock.</div>
        <table v-else class="tbl"><thead><tr><th>Product</th><th>Variant</th><th class="r">Available</th></tr></thead>
          <tbody><tr v-for="x in d.low_stock" :key="x.variant_id"><td>{{ x.name }}</td><td>{{ x.color }} {{ x.size }}</td><td class="r" :class="{ bad: x.available <= 0 }">{{ x.available }}</td></tr></tbody></table>
        <NuxtLink v-if="can('inventory') && d.low_stock_count" to="/inventory">View inventory →</NuxtLink></div>
      <div class="card"><h2>Best-selling products</h2>
        <div v-if="!d.best_selling.length" class="muted">No sales yet.</div>
        <table v-else class="tbl"><thead><tr><th>Product</th><th class="r">Qty</th><th class="r">Sales</th></tr></thead>
          <tbody><tr v-for="x in d.best_selling" :key="x.product_id"><td>{{ x.name }}</td><td class="r">{{ x.qty }}</td><td class="r">{{ money(x.revenue) }}</td></tr></tbody></table></div>
    </div>
    <div class="grid g2">
      <div class="card"><h2>Recent sales</h2>
        <div v-if="!d.recent_sales.length" class="muted">No sales yet.</div>
        <table v-else class="tbl"><tbody><tr v-for="s in d.recent_sales" :key="s.id"><td><NuxtLink :to="'/sales/' + s.id">{{ s.invoice_no }}</NuxtLink></td><td>{{ fmtDate(s.date) }}</td><td>{{ s.customer }}</td><td class="r">{{ money(s.total) }}</td><td><span class="badge" :class="STATUS_CLASS[s.status]">{{ s.status }}</span></td></tr></tbody></table></div>
      <div class="card"><h2>Recent purchases</h2>
        <div v-if="!d.recent_purchases.length" class="muted">No purchases yet.</div>
        <table v-else class="tbl"><tbody><tr v-for="p in d.recent_purchases" :key="p.id"><td><NuxtLink :to="'/purchases/' + p.id">{{ p.invoice_no }}</NuxtLink></td><td>{{ fmtDate(p.date) }}</td><td>{{ p.supplier }}</td><td class="r">{{ money(p.total) }}</td></tr></tbody></table></div>
    </div>
    <div class="grid g2">
      <div class="card"><h2>Sales by channel (this month)</h2>
        <div v-if="!d.by_channel.length" class="muted">No sales this month.</div>
        <div v-for="c in d.by_channel" :key="c.channel" style="margin-bottom:6px"><div class="spread"><span>{{ label(c.channel) }} ({{ c.n }})</span><b>{{ money(c.total) }}</b></div><div style="background:#e5e7eb;height:6px;border-radius:3px"><div :style="{ width: (c.total / maxCh * 100) + '%', background: '#2563eb', height: '6px', borderRadius: '3px' }"></div></div></div></div>
      <div class="card"><h2>Money received by method (this month)</h2>
        <div v-if="!d.by_method.length" class="muted">No payments this month.</div>
        <div v-for="m in d.by_method" :key="m.method" class="spread" style="padding:3px 0"><span>{{ label(m.method) }}</span><b>{{ money(m.total) }}</b></div></div>
    </div>
  </div>
  <div v-else class="muted">Loading…</div>
</template>
