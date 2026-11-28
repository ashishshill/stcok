<script setup lang="ts">
const s = ref<Record<string, any>>({}); const tab = ref('business'); const saving = ref(false)
const cats = ref<any[]>([]); const brands = ref<any[]>([]); const newCat = ref(''); const newBrand = ref('')
async function load() { s.value = await api('/api/settings') }
async function loadLists() { cats.value = await api('/api/settings/categories'); brands.value = await api('/api/settings/brands') }
async function save() { saving.value = true; if (await attempt(() => api('/api/settings', { method: 'PUT', body: s.value }), 'Settings saved')) await loadApp(); saving.value = false }
async function logo(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]; if (!file) return
  const fd = new FormData(); fd.append('file', file); const r: any = await api('/api/upload', { method: 'POST', body: fd }); s.value.business_logo = r.url
}
const methods = computed(() => String(s.value.payment_methods || '').split(',').map(x => x.trim()).filter(Boolean))
const nextNo = (k: string, p: string) => (s.value[p] || '') + String(Number(s.value[k] || 0) + 1).padStart(Number(s.value.number_padding || 6), '0')
const catAdd = async (kind: string, v: Ref<string>) => { if (await attempt(() => api('/api/settings/' + kind, { method: 'POST', body: { name: v.value } }))) { v.value = ''; loadLists() } }
async function rename(kind: string, row: any) { const n = prompt('New name', row.name); if (n && n !== row.name && await attempt(() => api(`/api/settings/${kind}/${row.id}`, { method: 'PUT', body: { name: n } }))) loadLists() }
async function remove(kind: string, row: any) { if (confirm(`Delete "${row.name}"?`) && await attempt(() => api(`/api/settings/${kind}/${row.id}`, { method: 'DELETE' }))) loadLists() }
onMounted(() => { load(); loadLists() })
</script>
<template>
  <div v-if="s.business_name !== undefined">
    <div class="page-head"><h1>Business Settings</h1><button class="btn btn-primary" :disabled="saving" @click="save">Save settings</button></div>
    <div class="tabs"><button v-for="t in [['business', 'Business'], ['invoice', 'Invoice & numbering'], ['sales', 'Sales & tax'], ['money', 'Payment methods & opening balances'], ['messages', 'Couriers & messages'], ['stock', 'Stock'], ['lists', 'Categories & brands'], ['backup', 'Backup schedule']]" :key="t[0]" :class="{ on: tab === t[0] }" @click="tab = t[0]">{{ t[1] }}</button></div>

    <div v-show="tab === 'business'" class="card form-grid">
      <label class="f">Business name<input v-model="s.business_name"></label><label class="f">Phone / contact<input v-model="s.business_phone"></label>
      <label class="f">Email<input v-model="s.business_email"></label><label class="f">Address<input v-model="s.business_address"></label>
      <label class="f">Currency code<input v-model="s.currency"></label><label class="f">Currency symbol<input v-model="s.currency_symbol"></label>
      <label class="f">Date format<select v-model="s.date_format"><option>DD/MM/YYYY</option><option>MM/DD/YYYY</option><option>YYYY-MM-DD</option></select></label>
      <label class="f">Time format<select v-model="s.time_format"><option value="12h">12 hour</option><option value="24h">24 hour</option></select></label>
      <label class="f">Time zone<input v-model="s.timezone"></label>
      <div><label class="f">Business logo<input type="file" accept="image/*" @change="logo"></label><div v-if="s.business_logo"><img :src="s.business_logo" style="max-height:60px;margin-top:6px"> <button class="btn btn-sm" @click="s.business_logo = ''">Remove</button></div></div>
    </div>

    <div v-show="tab === 'invoice'" class="card">
      <div class="form-grid">
        <label class="f">Sale invoice prefix<input v-model="s.sale_prefix"></label><label class="f">Order number prefix<input v-model="s.order_prefix"></label><label class="f">Purchase invoice prefix<input v-model="s.purchase_prefix"></label>
        <label class="f">Number length (zero padding)<input v-model="s.number_padding" type="number" min="1" max="10"></label>
        <label class="f">Last used sale no.<input v-model="s.counter_sale" type="number"></label><label class="f">Last used order no.<input v-model="s.counter_order" type="number"></label><label class="f">Last used purchase no.<input v-model="s.counter_purchase" type="number"></label>
      </div>
      <p class="muted">Next numbers: <b>{{ nextNo('counter_sale', 'sale_prefix') }}</b> · <b>{{ nextNo('counter_order', 'order_prefix') }}</b> · <b>{{ nextNo('counter_purchase', 'purchase_prefix') }}</b> — only raise "last used" numbers, never lower below existing documents.</p>
      <div class="form-grid">
        <label class="f">Invoice paper<select v-model="s.invoice_paper"><option value="a4">A4 / normal printer</option><option value="thermal">Thermal 80mm receipt</option></select></label>
        <label class="chk"><input v-model="s.invoice_show_logo" type="checkbox" true-value="1" false-value="0"> Show logo on invoice</label>
        <label class="f">Invoice header message<textarea v-model="s.invoice_header" /></label><label class="f">Invoice footer / terms<textarea v-model="s.invoice_footer" /></label>
      </div>
    </div>

    <div v-show="tab === 'sales'" class="card form-grid">
      <label class="f">Default delivery charge<input v-model="s.default_delivery_charge" type="number"></label>
      <label class="f">Default product sizes (comma separated)<input v-model="s.default_sizes"></label>
      <label class="chk"><input v-model="s.tax_enabled" type="checkbox" true-value="1" false-value="0"> Enable tax on sales</label>
      <label class="f">Tax name<input v-model="s.tax_name"></label><label class="f">Tax percent<input v-model="s.tax_percent" type="number" step="0.01"></label>
    </div>

    <div v-show="tab === 'money'" class="card">
      <label class="f" style="max-width:520px">Payment methods (comma separated, e.g. cash,bkash,nagad,bank)<input v-model="s.payment_methods"></label>
      <p class="muted">Each method gets its own account balance in Finance. Don't rename a method that already has transactions.</p>
      <h3>Opening balances</h3>
      <div class="form-grid"><label v-for="m in methods" :key="m" class="f">{{ label(m) }} opening balance<input v-model="s['opening_' + m]" type="number"></label></div>
    </div>

    <div v-show="tab === 'messages'" class="card">
      <label class="f">Couriers — one per line: <code>Name|tracking link with {tracking}</code></label>
      <textarea :value="String(s.couriers || '').split(';').join('\n')" style="min-height:130px" @input="s.couriers = ($event.target as HTMLTextAreaElement).value.split('\n').map(x => x.trim()).filter(Boolean).join(';')" />
      <div class="form-grid" style="margin-top:10px"><label class="f">Facebook page username (for Messenger links)<input v-model="s.facebook_page"></label><label class="f">Your WhatsApp number<input v-model="s.whatsapp_number"></label></div>
      <h3 style="margin-top:12px">Customer message templates <span class="muted">(placeholders: {name} {invoice} {total} {courier} {tracking} {business})</span></h3>
      <label class="f">Order confirmed<textarea v-model="s.msg_order_confirmed" /></label><label class="f">Order shipped<textarea v-model="s.msg_order_shipped" /></label><label class="f">Order delivered<textarea v-model="s.msg_order_delivered" /></label>
    </div>

    <div v-show="tab === 'stock'" class="card form-grid"><label class="f">Low stock threshold (alert when available ≤)<input v-model="s.low_stock_threshold" type="number" min="0"></label></div>

    <div v-show="tab === 'lists'" class="grid g2">
      <div class="card"><h2>Categories</h2><div class="row"><input v-model="newCat" placeholder="New category" @keyup.enter="catAdd('categories', newCat)"><button class="btn" @click="catAdd('categories', newCat)">Add</button></div>
        <table class="tbl"><tbody><tr v-for="c in cats" :key="c.id"><td>{{ c.name }} <span class="muted">({{ c.products }})</span></td><td class="r"><button class="btn btn-sm" @click="rename('categories', c)">Rename</button> <button class="btn btn-sm btn-danger" @click="remove('categories', c)">Delete</button></td></tr></tbody></table></div>
      <div class="card"><h2>Brands</h2><div class="row"><input v-model="newBrand" placeholder="New brand" @keyup.enter="catAdd('brands', newBrand)"><button class="btn" @click="catAdd('brands', newBrand)">Add</button></div>
        <table class="tbl"><tbody><tr v-for="c in brands" :key="c.id"><td>{{ c.name }} <span class="muted">({{ c.products }})</span></td><td class="r"><button class="btn btn-sm" @click="rename('brands', c)">Rename</button> <button class="btn btn-sm btn-danger" @click="remove('brands', c)">Delete</button></td></tr></tbody></table></div>
    </div>

    <div v-show="tab === 'backup'" class="card form-grid">
      <label class="chk"><input v-model="s.auto_backup" type="checkbox" true-value="1" false-value="0"> Automatic backup</label>
      <label class="f">Backup every (hours)<input v-model="s.auto_backup_hours" type="number" min="1"></label>
      <label class="f">Keep last N backups<input v-model="s.backup_keep" type="number" min="3"></label>
      <p class="muted">Backups run while the app is open on this computer. Manage, restore and download them under Backup & System.</p>
    </div>
    <div class="no-print"><button class="btn btn-primary" :disabled="saving" @click="save">Save settings</button></div>
  </div>
</template>
