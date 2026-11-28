import { allSettings, paymentMethods } from '../../utils/settings'
// Public (logged-in) app settings used by every page.
export default defineEventHandler(() => {
  const s = allSettings()
  const keep = ['business_name', 'business_logo', 'business_address', 'business_phone', 'business_email', 'currency', 'currency_symbol', 'default_delivery_charge', 'default_sizes', 'tax_enabled', 'tax_name', 'tax_percent', 'low_stock_threshold', 'couriers', 'facebook_page', 'whatsapp_number', 'invoice_header', 'invoice_footer', 'invoice_paper', 'invoice_show_logo', 'date_format', 'time_format', 'msg_order_confirmed', 'msg_order_shipped', 'msg_order_delivered']
  return { ...Object.fromEntries(keep.map(k => [k, s[k] ?? ''])), payment_methods: paymentMethods() }
})
