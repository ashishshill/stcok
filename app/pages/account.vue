<script setup lang="ts">
const user = useUser(); const f = reactive({ current: '', next: '', again: '' })
async function save() {
  if (f.next !== f.again) return toast('New passwords do not match', 'err')
  if (await attempt(() => api('/api/auth/password', { method: 'POST', body: { current: f.current, next: f.next } }), 'Password changed')) { f.current = f.next = f.again = ''; user.value = await $fetch('/api/me') }
}
</script>
<template>
  <div><div class="page-head"><h1>My Account</h1></div>
    <div class="card" style="max-width:420px"><p>Logged in as <b>{{ user?.username }}</b> ({{ user?.role }})</p>
      <h2>Change password</h2>
      <label class="f">Current password<input v-model="f.current" type="password"></label><br>
      <label class="f">New password (min 6)<input v-model="f.next" type="password"></label><br>
      <label class="f">New password again<input v-model="f.again" type="password"></label><br>
      <button class="btn btn-primary" @click="save">Change password</button></div></div>
</template>
