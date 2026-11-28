<script setup lang="ts">
const tab = ref('users')
const users = ref<any[]>([]); const perms = ref<any>({ modules: [], roles: {} })
const modal = ref(false); const f = reactive<any>({ id: null, username: '', name: '', role: 'sales', password: '', active: true })
const activity = ref<any[]>([]); const logins = ref<any[]>([]); const q = reactive({ q: '', user: '', from: '', to: '' })
async function loadUsers() { users.value = await api('/api/staff/users') }
async function loadPerms() { perms.value = await api('/api/staff/permissions') }
async function loadActivity() { activity.value = await api('/api/staff/activity?' + qstr(q)) }
async function loadLogins() { logins.value = await api('/api/staff/logins?' + qstr({ ...q, q: '' })) }
function add() { Object.assign(f, { id: null, username: '', name: '', role: 'sales', password: '', active: true }); modal.value = true }
function edit(u: any) { Object.assign(f, { id: u.id, username: u.username, name: u.name, role: u.role, password: '', active: !!u.active }); modal.value = true }
async function save() {
  const ok = await attempt(() => f.id ? api('/api/staff/users/' + f.id, { method: 'PUT', body: { name: f.name, role: f.role, active: f.active, password: f.password || undefined } }) : api('/api/staff/users', { method: 'POST', body: f }), 'Saved')
  if (ok) { modal.value = false; loadUsers() }
}
async function togglePerm(role: string, mod: string) {
  const cur: string[] = perms.value.roles[role]; const next = cur.includes(mod) ? cur.filter(m => m !== mod) : [...cur, mod]
  if (await attempt(() => api('/api/staff/permissions', { method: 'PUT', body: { role, modules: next } }))) perms.value.roles[role] = next
}
watch(tab, t => { if (t === 'perms') loadPerms(); if (t === 'activity') loadActivity(); if (t === 'logins') loadLogins() })
onMounted(loadUsers)
const roleHelp: Record<string, string> = { admin: 'Full access to everything', sales: 'Sales staff: POS, orders, customers, returns', inventory: 'Inventory staff: products, stock, purchases, suppliers' }
</script>
<template>
  <div>
    <div class="page-head"><h1>Staff & Users</h1><button v-if="tab === 'users'" class="btn btn-primary" @click="add">+ Add user</button></div>
    <div class="tabs"><button v-for="t in [['users', 'Users'], ['perms', 'Role permissions'], ['activity', 'Activity log'], ['logins', 'Login history']]" :key="t[0]" :class="{ on: tab === t[0] }" @click="tab = t[0]">{{ t[1] }}</button></div>

    <div v-if="tab === 'users'" class="tbl-wrap"><table class="tbl"><thead><tr><th>Username</th><th>Name</th><th>Role</th><th>Status</th><th>Last login</th><th /></tr></thead>
      <tbody><tr v-for="u in users" :key="u.id"><td>{{ u.username }}</td><td>{{ u.name }}</td><td><span class="badge info">{{ u.role }}</span></td>
        <td><span class="badge" :class="u.active ? 'ok' : 'bad'">{{ u.active ? 'Active' : 'Disabled' }}</span></td><td>{{ fmtDateTime(u.last_login) || '—' }}</td><td class="r"><button class="btn btn-sm" @click="edit(u)">Edit / reset password</button></td></tr></tbody></table></div>

    <div v-if="tab === 'perms'" class="card">
      <p class="muted">Choose what each role can open. Admin always has full access. Staff, Settings and Backup/System are admin-only.</p>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Section</th><th v-for="(m, role) in perms.roles" :key="role">{{ role }}</th></tr></thead>
        <tbody><tr v-for="mod in perms.modules.filter((m: string) => !['staff', 'settings', 'system'].includes(m))" :key="mod"><td>{{ label(mod) }}</td>
          <td v-for="(m, role) in perms.roles" :key="role"><input type="checkbox" :checked="m.includes(mod)" :disabled="role === 'admin'" @change="togglePerm(String(role), mod)"></td></tr></tbody></table></div>
      <p v-for="(h, r) in roleHelp" :key="r" class="muted"><b>{{ r }}</b>: {{ h }}</p>
    </div>

    <div v-if="tab === 'activity'">
      <div class="filters"><label class="f">Search<input v-model="q.q" @keyup.enter="loadActivity"></label><label class="f">User<select v-model="q.user"><option value="">All</option><option v-for="u in users" :key="u.id" :value="u.username">{{ u.username }}</option></select></label>
        <label class="f">From<input v-model="q.from" type="date"></label><label class="f">To<input v-model="q.to" type="date"></label><button class="btn" @click="loadActivity">Filter</button><ExportBar :rows="activity" :cols="[{ key: 'at', label: 'Time' }, { key: 'username', label: 'User' }, { key: 'method', label: 'Method' }, { key: 'path', label: 'Action' }]" filename="activity-log" /></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Time</th><th>User</th><th>Method</th><th>Action</th></tr></thead>
        <tbody><tr v-for="a in activity" :key="a.id"><td class="nowrap">{{ fmtDateTime(a.at) }}</td><td>{{ a.username }}</td><td>{{ a.method }}</td><td>{{ a.path }}</td></tr><tr v-if="!activity.length"><td colspan="4" class="empty">No activity</td></tr></tbody></table></div>
    </div>

    <div v-if="tab === 'logins'">
      <div class="filters"><label class="f">User<select v-model="q.user"><option value="">All</option><option v-for="u in users" :key="u.id" :value="u.username">{{ u.username }}</option></select></label>
        <label class="f">From<input v-model="q.from" type="date"></label><label class="f">To<input v-model="q.to" type="date"></label><button class="btn" @click="loadLogins">Filter</button></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Time</th><th>User</th><th>Result</th><th>IP</th><th>Device</th></tr></thead>
        <tbody><tr v-for="a in logins" :key="a.id"><td class="nowrap">{{ fmtDateTime(a.at) }}</td><td>{{ a.username }}</td><td><span class="badge" :class="a.success ? 'ok' : 'bad'">{{ a.success ? 'Success' : 'Failed' }}</span></td><td>{{ a.ip }}</td><td class="muted" style="max-width:340px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">{{ a.user_agent }}</td></tr><tr v-if="!logins.length"><td colspan="5" class="empty">No logins</td></tr></tbody></table></div>
    </div>

    <AppModal v-model="modal" :title="f.id ? 'Edit user' : 'Add user'">
      <div class="form-grid">
        <label class="f">Username<input v-model="f.username" :disabled="!!f.id"></label>
        <label class="f">Full name<input v-model="f.name"></label>
        <label class="f">Role<select v-model="f.role"><option value="admin">Admin</option><option value="sales">Sales staff</option><option value="inventory">Inventory staff</option></select></label>
        <label class="f">{{ f.id ? 'New password (leave blank to keep)' : 'Password (min 6)' }}<input v-model="f.password" type="text" autocomplete="off"></label>
        <label v-if="f.id" class="chk"><input v-model="f.active" type="checkbox"> Active</label>
      </div>
      <p class="muted" style="font-size:12px">The user must change this password at next login.</p>
      <button class="btn btn-primary" @click="save">Save</button>
    </AppModal>
  </div>
</template>
