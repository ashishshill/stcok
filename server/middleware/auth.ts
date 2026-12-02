import { currentUser } from '../utils/auth'
import { run } from '../utils/db'

// API segment -> permission module. Segments listed in OPEN only need a login.
const OPEN = new Set(['auth', 'me', 'app', 'lookup', 'invoice'])
const MODULE_OF: Record<string, string> = { dashboard: 'dashboard', products: 'products', inventory: 'inventory', purchases: 'purchases', suppliers: 'suppliers', sales: 'sales', orders: 'orders', customers: 'customers', expenses: 'expenses', returns: 'returns', finance: 'finance', reports: 'reports', insights: 'reports', marketing: 'marketing', staff: 'staff', settings: 'settings', system: 'system', upload: 'products', drive: 'products' }

export default defineEventHandler((event) => {
  const path = event.path.split('?')[0]
  if (!path.startsWith('/api/')) return
  const seg = path.split('/')[2]
  if (seg === 'auth' && path === '/api/auth/login') return
  const user = currentUser(event)
  if (!user) throw createError({ statusCode: 401, statusMessage: 'Please log in' })
  if (!OPEN.has(seg)) {
    const mod = MODULE_OF[seg]
    if (!mod || !user.perms.includes(mod)) throw createError({ statusCode: 403, statusMessage: 'You do not have permission for this section' })
  }
  if (event.method !== 'GET' && !path.startsWith('/api/auth')) {
    event.node.res.on('finish', () => {
      try { if (event.node.res.statusCode < 400) run('INSERT INTO activity_logs(user_id,username,method,path,summary) VALUES (?,?,?,?,?)', user.id, user.username, event.method, path, `${event.method} ${path}`) } catch {}
    })
  }
})
