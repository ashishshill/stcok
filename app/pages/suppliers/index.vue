<script setup lang="ts">
const f = reactive({ q: '', active: '', due: '' }); const rows = ref<any[]>([])
const show = ref(false); const form = reactive<any>({ id: null, name: '', phone: '', address: '', email: '', notes: '' })
async function load() { rows.value = await api('/api/suppliers?' + qstr(f)) }
onMounted(load); let t: any; watch(f, () => { clearTimeout(t); t = setTimeout(load, 250) })
function edit(s?: any) { Object.assign(form, s ? { id: s.id, name: s.name, phone: s.phone || '', address: s.address || '', email: s.email || '', notes: s.notes || '' } : { id: null, name: '', phone: '', address: '', email: '', notes: '' }); show.value = true }
async function save() { if (await attempt(() => api(form.id ? '/api/suppliers/' + form.id : '/api/suppliers', { method: form.id ? 'PUT' : 'POST', body: form }), 'Supplier saved')) { show.value = false; load() } }
async function toggle(s: any) { await api(`/api/suppliers/${s.id}/toggle`, { method: 'POST' }); load() }
const tot = computed(() => ({ p: rows.value.reduce((a, x) => a + x.total_purchases, 0), pay: rows.value.reduce((a, x) => a + x.total_payments, 0), due: rows.value.reduce((a, x) => a + x.due, 0) }))
</script>
<template>
  <div>
    <div class="page-head"><h1>Suppliers</h1><button class="btn btn-primary" @click="edit()">+ Add Supplier</button></div>
    <div class="filters"><label class="f">Search<input v-model="f.q" placeholder="Name / phone / email"></label><label class="f">Show<select v-model="f.active"><option value="">Active</option><option value="0">Inactive</option><option value="all">All</option></select></label><label class="chk"><input v-model="f.due" type="checkbox" true-value="1" false-value=""> With due only</label></div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Name</th><th>Phone</th><th>Address</th><th class="r">Total purchases</th><th class="r">Total payments</th><th class="r">Due</th><th></th></tr></thead>
      <tbody><tr v-for="s in rows" :key="s.id"><td><NuxtLink :to="`/suppliers/${s.id}`"><b>{{ s.name }}</b></NuxtLink> <span v-if="!s.active" class="badge">inactive</span></td><td>{{ s.phone }}</td><td>{{ s.address }}</td><td class="r">{{ money(s.total_purchases) }}</td><td class="r">{{ money(s.total_payments) }}</td><td class="r" :class="{ bad: s.due > 0.005 }">{{ money(s.due) }}</td>
        <td class="nowrap"><NuxtLink class="btn btn-sm" :to="`/suppliers/${s.id}`">Ledger</NuxtLink> <button class="btn btn-sm" @click="edit(s)">Edit</button> <button class="btn btn-sm" @click="toggle(s)">{{ s.active ? 'Deactivate' : 'Activate' }}</button></td></tr>
        <tr v-if="!rows.length"><td colspan="7" class="empty">No suppliers.</td></tr></tbody>
      <tfoot><tr><td colspan="3">Total</td><td class="r">{{ money(tot.p) }}</td><td class="r">{{ money(tot.pay) }}</td><td class="r">{{ money(tot.due) }}</td><td></td></tr></tfoot></table></div>
    <AppModal v-model="show" :title="form.id ? 'Edit supplier' : 'Add supplier'"><div class="form-grid"><label class="f">Name *<input v-model="form.name"></label><label class="f">Phone<input v-model="form.phone"></label><label class="f">Email<input v-model="form.email"></label><label class="f">Address<input v-model="form.address"></label></div><label class="f" style="margin-top:8px">Notes<textarea v-model="form.notes" /></label><p><button class="btn btn-primary" @click="save">Save</button></p></AppModal>
  </div>
</template>
