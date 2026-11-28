<script setup lang="ts">
const f = reactive({ q: '', type: '' }); const rows = ref<any[]>([])
async function load() { rows.value = await api('/api/customers?' + qstr(f)) }
onMounted(load); watch(f, load)
const blank = () => ({ id: null as any, name: '', phone: '', address: '', email: '', type: 'regular', notes: '' })
const m = reactive({ show: false, c: blank() })
const add = () => { m.c = blank(); m.show = true }
const edit = (c: any) => { m.c = { ...c }; m.show = true }
async function save(force = false) {
  const c = m.c
  try {
    await api(c.id ? '/api/customers/' + c.id : '/api/customers', { method: c.id ? 'PUT' : 'POST', body: { ...c, force }, silent: true })
    toast('Customer saved', 'ok'); m.show = false; load()
  } catch (e: any) {
    if (e?.statusCode === 409) { if (confirm((e.data?.statusMessage || 'Phone already exists') + '. Save anyway?')) save(true) }
    else toast(e?.data?.statusMessage || 'Could not save', 'err')
  }
}
async function del(c: any) { if (confirm('Delete ' + c.name + '?') && await attempt(() => api('/api/customers/' + c.id, { method: 'DELETE' }), 'Deleted')) load() }
const cols: Col[] = [{ key: 'name', label: 'Name' }, { key: 'phone', label: 'Phone' }, { key: 'address', label: 'Address' }, { key: 'email', label: 'Email' }, { key: 'type', label: 'Type' }, { key: 'orders', label: 'Orders' }, { key: 'spending', label: 'Total spending' }, { key: 'due', label: 'Due' }]
</script>
<template>
  <div>
    <div class="page-head"><h1>Customers</h1><div class="actions"><ExportBar :rows="rows" :cols="cols" filename="customers" /><button class="btn btn-primary" @click="add">+ Add customer</button></div></div>
    <div class="filters no-print"><label class="f">Search<input v-model="f.q" placeholder="name / phone / email"></label><label class="f">Type<select v-model="f.type"><option value="">All</option><option value="regular">Regular</option><option value="vip">VIP</option></select></label></div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Name</th><th>Phone</th><th>Address</th><th>Type</th><th class="r">Orders</th><th class="r">Total spending</th><th class="r">Due</th><th class="no-print"></th></tr></thead>
      <tbody><tr v-for="c in rows" :key="c.id"><td><NuxtLink :to="'/customers/' + c.id">{{ c.name }}</NuxtLink></td><td>{{ c.phone }}</td><td>{{ c.address }}</td><td><span class="badge" :class="c.type === 'vip' ? 'warn' : ''">{{ c.type }}</span></td><td class="r">{{ c.orders }}</td><td class="r">{{ money(c.spending) }}</td><td class="r" :class="{ bad: c.due > 0.01 }">{{ money(c.due) }}</td>
        <td class="no-print nowrap"><button class="btn btn-sm" @click="edit(c)">Edit</button> <button class="btn btn-sm btn-danger" @click="del(c)">Delete</button></td></tr>
        <tr v-if="!rows.length"><td colspan="8" class="empty">No customers</td></tr></tbody></table></div>
    <AppModal v-model="m.show" :title="m.c.id ? 'Edit customer' : 'Add customer'"><div class="form-grid">
      <label class="f">Name *<input v-model="m.c.name"></label><label class="f">Phone<input v-model="m.c.phone"></label><label class="f">Email<input v-model="m.c.email"></label>
      <label class="f">Type<select v-model="m.c.type"><option value="regular">Regular</option><option value="vip">VIP</option></select></label></div>
      <label class="f" style="margin-top:8px">Address<textarea v-model="m.c.address" /></label><label class="f">Notes<textarea v-model="m.c.notes" /></label><br><button class="btn btn-primary" @click="save()">Save</button></AppModal>
  </div>
</template>
