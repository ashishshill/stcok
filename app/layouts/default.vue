<script setup lang="ts">
const user = useUser(); const app = useApp(); const open = ref(false); const route = useRoute()
const nav = [
  { g: '', items: [['/', 'Dashboard', 'dashboard']] },
  { g: 'Sell', items: [['/pos', 'POS / New Sale', 'sales'], ['/sales', 'Sales History', 'sales'], ['/orders', 'Orders', 'orders'], ['/returns', 'Returns & Exchange', 'returns'], ['/customers', 'Customers', 'customers']] },
  { g: 'Stock', items: [['/products', 'Products', 'products'], ['/inventory', 'Inventory', 'inventory'], ['/purchases', 'Purchases', 'purchases'], ['/suppliers', 'Suppliers', 'suppliers'], ['/labels', 'Barcode Labels', 'products']] },
  { g: 'Money', items: [['/expenses', 'Expenses', 'expenses'], ['/finance', 'Finance', 'finance'], ['/reports', 'Reports', 'reports'], ['/insights', 'Stock Insights', 'reports'], ['/marketing', 'Marketing', 'marketing']] },
  { g: 'Admin', items: [['/staff', 'Staff & Users', 'staff'], ['/settings', 'Settings', 'settings'], ['/system', 'Backup & System', 'system']] }
]
watch(() => route.path, () => { open.value = false })
async function logout() { await api('/api/auth/logout', { method: 'POST' }); user.value = null; navigateTo('/login') }
</script>
<template>
  <div class="layout">
    <div class="topbar no-print"><button class="btn" @click="open = !open">☰</button><b>{{ app.business_name }}</b></div>
    <aside class="sidebar no-print" :class="{ open }">
      <div class="brand">{{ app.business_name }}</div>
      <template v-for="s in nav" :key="s.g">
        <template v-if="s.items.some(i => can(i[2]))">
          <div v-if="s.g" class="grp">{{ s.g }}</div>
          <NuxtLink v-for="i in s.items.filter(i => can(i[2]))" :key="i[0]" :to="i[0]">{{ i[1] }}</NuxtLink>
        </template>
      </template>
      <div class="grp">Account</div>
      <NuxtLink to="/account">{{ user?.name || user?.username }} ({{ user?.role }})</NuxtLink>
      <a href="#" @click.prevent="logout">Logout</a>
    </aside>
    <main class="main">
      <div v-if="user?.must_change_password" class="alert no-print">You are using the default password. <NuxtLink to="/account">Change it now</NuxtLink>.</div>
      <slot />
    </main>
    <div class="toasts no-print"><div v-for="t in useToasts().value" :key="t.id" class="toast" :class="t.type">{{ t.msg }}</div></div>
  </div>
</template>
