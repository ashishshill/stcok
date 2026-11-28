export const ORDER_FLOW: { status: string; label: string }[] = [
  { status: 'pending', label: 'Pending' }, { status: 'confirmed', label: 'Confirmed' }, { status: 'processing', label: 'Processing' },
  { status: 'ready', label: 'Ready for delivery' }, { status: 'shipped', label: 'Shipped' }, { status: 'delivered', label: 'Delivered' }
]
export const CHANNELS = [['facebook', 'Facebook'], ['instagram', 'Instagram'], ['whatsapp', 'WhatsApp'], ['direct', 'Direct']]
export const RETURN_REASONS = ['Wrong size', 'Defective', 'Color mismatch', 'Customer changed mind', 'Damaged in transit', 'Other']
export const statusLabel = (s: string) => ORDER_FLOW.find(f => f.status === s)?.label || label(s)
/** couriers setting: "Name|trackingUrl;Name2|" */
export function courierList(): { name: string; url: string }[] {
  return String(useApp().value.couriers || '').split(';').map(s => s.trim()).filter(Boolean).map(s => { const [n, u] = s.split('|'); return { name: n.trim(), url: (u || '').trim() } })
}
export function trackingUrl(courier?: string | null, tracking?: string | null) {
  const c = courierList().find(x => x.name === courier); if (!c?.url || !tracking) return ''
  return c.url.replace('{tracking}', encodeURIComponent(tracking))
}
export function renderMsg(tpl: string, sale: any) {
  const app = useApp().value
  return String(tpl || '').replace(/\{(\w+)\}/g, (_, k) => ({ name: sale.customer_name || 'Customer', invoice: sale.invoice_no, total: money(sale.total), courier: sale.courier || '', tracking: sale.tracking_no || '', business: app.business_name } as any)[k] ?? '')
}
export const payState = (s: any) => s.status === 'cancelled' || s.status === 'returned' ? '' : s.due <= 0.01 ? 'Paid' : s.paid > 0 ? 'Partial' : 'Unpaid'
export const payClass = (p: string) => (p === 'Paid' ? 'ok' : p === 'Partial' ? 'warn' : p === 'Unpaid' ? 'bad' : '')
export const saleCols: Col[] = [
  { key: 'invoice_no', label: 'Invoice' }, { key: 'date', label: 'Date' }, { key: 'kind', label: 'Type' }, { key: 'channel', label: 'Channel' }, { key: 'customer_name', label: 'Customer' },
  { key: 'customer_phone', label: 'Phone' }, { key: 'status', label: 'Status' }, { key: 'total', label: 'Total' }, { key: 'return_adj', label: 'Return adj.' }, { key: 'paid', label: 'Paid' }, { key: 'due', label: 'Due' }, { key: 'methods', label: 'Methods' }
]
