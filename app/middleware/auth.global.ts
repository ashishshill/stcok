export default defineNuxtRouteMiddleware(async (to) => {
  const user = useUser()
  if (to.path === '/login') return
  if (!user.value) {
    try { user.value = await $fetch('/api/me'); await loadApp() } catch { return navigateTo('/login') }
  }
  // page permission: first path segment -> module
  const map: Record<string, string> = { '': 'dashboard', products: 'products', inventory: 'inventory', purchases: 'purchases', suppliers: 'suppliers', pos: 'sales', sales: 'sales', orders: 'orders', customers: 'customers', expenses: 'expenses', returns: 'returns', finance: 'finance', reports: 'reports', insights: 'reports', marketing: 'marketing', staff: 'staff', settings: 'settings', system: 'system', labels: 'products' }
  const seg = to.path.split('/')[1] || ''
  const mod = map[seg]
  if (mod && !user.value.perms.includes(mod)) { toast('You do not have permission for that page', 'err'); return navigateTo(user.value.perms.includes('dashboard') ? '/' : '/account') }
})
