<script setup lang="ts">
const tab = ref('overview'); const ov = ref<any>(null); const backups = ref<any[]>([]); const errors = ref<any[]>([]); const activity = ref<any[]>([]); const storage = ref<any>(null)
const note = ref(''); const busy = ref(false); const aq = ref('')
const size = (n: number) => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : (n / 1024).toFixed(0) + ' KB'
async function loadOv() { ov.value = await api('/api/system/overview') }
async function loadBackups() { backups.value = await api('/api/system/backups') }
async function loadErrors() { errors.value = await api('/api/system/errors') }
async function loadActivity() { activity.value = await api('/api/system/activity?q=' + encodeURIComponent(aq.value)) }
async function loadStorage() { storage.value = await api('/api/system/storage') }
async function backupNow() { busy.value = true; if (await attempt(() => api('/api/system/backups', { method: 'POST', body: { note: note.value } }), 'Backup created')) { note.value = ''; loadBackups(); loadOv() } busy.value = false }
async function del(b: any) { if (confirm('Delete backup ' + b.name + '?') && await attempt(() => api('/api/system/backups/' + b.id, { method: 'DELETE' }), 'Deleted')) loadBackups() }
async function restore(b: any) {
  if (!confirm(`Restore the database from ${b.name}?\n\nCurrent data will be replaced (a safety copy is made first). Everyone will be logged out.`)) return
  busy.value = true
  if (await attempt(() => api('/api/system/backups/' + b.id + '/restore', { method: 'POST' }), 'Restored. Please log in again.')) { useUser().value = null; navigateTo('/login') }
  busy.value = false
}
async function restoreUpload(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]; if (!file) return
  if (!confirm('Replace ALL current data with the uploaded database file? A safety copy is made first.')) return
  const fd = new FormData(); fd.append('file', file)
  if (await attempt(() => api('/api/system/restore-upload', { method: 'POST', body: fd }), 'Restored. Please log in again.')) { useUser().value = null; navigateTo('/login') }
}
async function clearErrors() { if (await attempt(() => api('/api/system/errors', { method: 'DELETE' }))) loadErrors() }
async function optimize() { if (await attempt(() => api('/api/system/optimize', { method: 'POST' }), 'Database optimised')) loadOv() }
async function cleanUploads() { if (confirm('Delete image files not used by any product or the logo?')) { const r: any = await api('/api/system/storage/clean-uploads', { method: 'POST' }); toast(`Removed ${r.removed} files`, 'ok'); loadStorage() } }
const keep = ref(10)
async function prune() { if (confirm(`Delete all but the newest ${keep.value} backups?`)) { const r: any = await api('/api/system/storage/prune-backups', { method: 'POST', body: { keep: keep.value } }); toast(`Removed ${r.removed} backups`, 'ok'); loadStorage(); loadBackups() } }
watch(tab, t => { if (t === 'backups') loadBackups(); if (t === 'logs') { loadErrors(); loadActivity() } if (t === 'storage') loadStorage(); if (t === 'overview') loadOv() })
onMounted(() => { loadOv(); loadBackups() })
</script>
<template>
  <div>
    <div class="page-head"><h1>Backup & System</h1></div>
    <div class="tabs"><button v-for="t in [['overview', 'Health & overview'], ['backups', 'Backups'], ['logs', 'Error & activity logs'], ['storage', 'Local storage'], ['export', 'Export data']]" :key="t[0]" :class="{ on: tab === t[0] }" @click="tab = t[0]">{{ t[1] }}</button></div>

    <div v-if="tab === 'overview' && ov">
      <div class="grid g4" style="margin-bottom:14px">
        <StatCard label="Database size" :value="size(ov.dbSize)" :sub="ov.journal + ' mode'" /><StatCard label="Product images" :value="size(ov.uploadsSize)" :sub="ov.uploadsCount + ' files'" />
        <StatCard label="Backups size" :value="size(ov.backupsSize)" /><StatCard label="Last backup" :value="ov.lastBackup ? fmtDateTime(ov.lastBackup.created_at) : 'Never'" :sub="ov.autoBackup ? 'Auto backup ON' : 'Auto backup OFF'" :tone="ov.lastBackup ? '' : 'bad'" />
      </div>
      <div class="card"><div class="spread"><h2>Database health</h2><button class="btn" @click="optimize">Optimise database</button></div>
        <table class="tbl"><tbody><tr v-for="c in ov.health" :key="c.name"><td>{{ c.name }}</td><td><span class="badge" :class="c.ok ? 'ok' : 'bad'">{{ c.ok ? 'OK' : 'Problem' }}</span></td><td class="muted">{{ c.detail }}</td></tr></tbody></table>
        <p class="muted">Errors logged: {{ ov.errorCount }} · Data folder: <code>{{ ov.dataDir }}</code> · Node {{ ov.node }}</p></div>
      <div class="card"><h2>Table sizes</h2><div class="grid g-auto"><div v-for="t in ov.tables" :key="t.name" class="row spread"><span>{{ t.name }}</span><b>{{ qty(t.rows) }}</b></div></div></div>
    </div>

    <div v-if="tab === 'backups'">
      <div class="card"><div class="row"><input v-model="note" placeholder="Note (optional)" style="min-width:240px"><button class="btn btn-primary" :disabled="busy" @click="backupNow">Backup now</button>
        <span class="muted">|</span><label class="f" style="display:inline">Restore from a .db file: <input type="file" accept=".db" @change="restoreUpload"></label></div>
        <p class="muted" style="margin-bottom:0">A backup contains the full database and all product images. Copy the <code>data/backups</code> folder to a USB drive or cloud folder regularly — a backup on the same disk won't survive a disk failure.</p></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Backup</th><th>Type</th><th>Date</th><th class="r">Size</th><th>Note</th><th /></tr></thead>
        <tbody><tr v-for="b in backups" :key="b.id"><td>{{ b.name }}</td><td><span class="badge" :class="b.kind === 'auto' ? '' : 'info'">{{ b.kind }}</span></td><td class="nowrap">{{ fmtDateTime(b.created_at) }}</td><td class="r">{{ size(b.size || 0) }}</td><td>{{ b.note }}</td>
          <td class="r nowrap"><template v-if="b.exists"><a class="btn btn-sm" :href="`/api/system/backups/${b.id}/download`">Download</a> <button class="btn btn-sm" :disabled="busy" @click="restore(b)">Restore</button></template><span v-else class="bad">file missing</span> <button class="btn btn-sm btn-danger" @click="del(b)">Delete</button></td></tr>
          <tr v-if="!backups.length"><td colspan="6" class="empty">No backups yet</td></tr></tbody></table></div>
    </div>

    <div v-if="tab === 'logs'">
      <div class="card"><div class="spread"><h2>Error log</h2><button class="btn btn-sm" @click="clearErrors">Clear</button></div>
        <div class="tbl-wrap" style="max-height:320px;overflow:auto"><table class="tbl"><thead><tr><th>Time</th><th>Path</th><th>Message</th></tr></thead><tbody><tr v-for="e in errors" :key="e.id"><td class="nowrap">{{ fmtDateTime(e.at) }}</td><td>{{ e.path }}</td><td><details><summary>{{ e.message }}</summary><pre style="white-space:pre-wrap;font-size:11px">{{ e.stack }}</pre></details></td></tr><tr v-if="!errors.length"><td colspan="3" class="empty">No errors 🎉</td></tr></tbody></table></div></div>
      <div class="card"><div class="spread"><h2>System activity log</h2><div class="row"><input v-model="aq" placeholder="Search…" @keyup.enter="loadActivity"><button class="btn btn-sm" @click="loadActivity">Search</button></div></div>
        <div class="tbl-wrap" style="max-height:380px;overflow:auto"><table class="tbl"><thead><tr><th>Time</th><th>User</th><th>Action</th></tr></thead><tbody><tr v-for="a in activity" :key="a.id"><td class="nowrap">{{ fmtDateTime(a.at) }}</td><td>{{ a.username }}</td><td>{{ a.method }} {{ a.path }}</td></tr></tbody></table></div></div>
    </div>

    <div v-if="tab === 'storage' && storage" class="grid g2">
      <div class="card"><h2>Disk usage</h2><table class="tbl"><tbody><tr><td>Database</td><td class="r">{{ size(storage.dbSize) }}</td></tr><tr><td>Product images ({{ storage.uploads }} files)</td><td class="r">{{ size(storage.uploadsSize) }}</td></tr><tr><td>Backups</td><td class="r">{{ size(storage.backupsSize) }}</td></tr></tbody></table></div>
      <div class="card"><h2>Clean up</h2><p>Unused images: <b>{{ storage.unused.length }}</b> ({{ size(storage.unusedSize) }})</p><button class="btn" :disabled="!storage.unused.length" @click="cleanUploads">Delete unused images</button>
        <hr style="border:0;border-top:1px solid var(--line);margin:14px 0"><div class="row">Keep newest <input v-model.number="keep" type="number" min="1" style="width:70px"> backups <button class="btn" @click="prune">Delete older backups</button></div></div>
    </div>

    <div v-if="tab === 'export'" class="card"><h2>Export complete business data</h2>
      <p>Download everything so you always own your data.</p>
      <div class="row"><a class="btn btn-primary" href="/api/system/export">Download all data (JSON)</a><a class="btn" href="/api/system/download-db">Download database file (.db)</a></div>
      <p class="muted">The .db file can be restored from the Backups tab and opened with any SQLite viewer. Per-table CSV / Excel exports are on each list page and in Reports.</p></div>
  </div>
</template>
