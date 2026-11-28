import type { DatabaseSync } from 'node:sqlite'
import { hashPassword } from './password'

export const DEFAULT_SETTINGS: Record<string, string> = {
  business_name: 'Velora Steps BD', business_logo: '', business_address: '', business_phone: '', business_email: '',
  currency: 'BDT', currency_symbol: '৳',
  invoice_header: 'Thank you for shopping with us!', invoice_footer: 'Exchange within 7 days with invoice. Shoes must be unused.',
  invoice_paper: 'a4', invoice_show_logo: '1',
  sale_prefix: 'INV-', order_prefix: 'ORD-', purchase_prefix: 'PUR-', number_padding: '6',
  default_delivery_charge: '100', default_sizes: '36,37,38,39,40,41,42,43,44,45',
  payment_methods: 'cash,bkash,nagad,bank',
  tax_enabled: '0', tax_name: 'VAT', tax_percent: '0',
  low_stock_threshold: '5',
  date_format: 'DD/MM/YYYY', time_format: '12h', timezone: 'Asia/Dhaka',
  couriers: 'Steadfast|https://steadfast.com.bd/t/{tracking};Pathao|https://pathao.com/track/{tracking};RedX|https://redx.com.bd/track-parcel/?trackingId={tracking};Paperfly|;Sundarban|;SA Paribahan|;Other|',
  facebook_page: '', whatsapp_number: '',
  msg_order_confirmed: 'Dear {name}, your order {invoice} is confirmed. Total: {total}. Thank you for shopping with {business}.',
  msg_order_shipped: 'Dear {name}, your order {invoice} has been shipped via {courier}. Tracking: {tracking}.',
  msg_order_delivered: 'Dear {name}, your order {invoice} has been delivered. Thank you for choosing {business}!',
  auto_backup: '1', auto_backup_hours: '24', backup_keep: '30',
  opening_cash: '0', opening_bank: '0', opening_bkash: '0', opening_nagad: '0',
  perm_sales: JSON.stringify(['dashboard', 'sales', 'orders', 'customers', 'returns']),
  perm_inventory: JSON.stringify(['dashboard', 'products', 'inventory', 'purchases', 'suppliers'])
}

export function seed(db: DatabaseSync) {
  const ins = db.prepare('INSERT OR IGNORE INTO settings(key,value) VALUES (?,?)')
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) ins.run(k, v)
  const u = db.prepare('SELECT COUNT(*) c FROM users').get() as any
  if (!u.c) db.prepare('INSERT INTO users(username,name,password_hash,role,must_change_password) VALUES (?,?,?,?,1)').run('admin', 'Administrator', hashPassword('admin123'), 'admin')
  const cat = db.prepare('INSERT OR IGNORE INTO categories(name) VALUES (?)')
  for (const c of ['Sneakers', 'Sandals', 'Formal', 'Loafers', 'Boots', 'Heels', 'Slippers', 'Sports']) cat.run(c)
  const exp = db.prepare('INSERT OR IGNORE INTO expense_categories(name) VALUES (?)')
  for (const c of ['Facebook Boosting', 'Packaging', 'Delivery', 'Transportation', 'Employee Salary', 'Rent', 'Electricity Bill', 'Other']) exp.run(c)
}
