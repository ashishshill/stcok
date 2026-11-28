<script setup lang="ts">
definePageMeta({ layout: false })
const username = ref(''); const password = ref(''); const busy = ref(false)
async function go() {
  busy.value = true
  try { await api('/api/auth/login', { method: 'POST', body: { username: username.value, password: password.value } }); useUser().value = await $fetch('/api/me'); await loadApp(); navigateTo('/') } catch {} finally { busy.value = false }
}
</script>
<template>
  <div class="login-wrap">
    <form class="card login" @submit.prevent="go">
      <h1 style="margin-bottom:4px">Velora Steps BD</h1><p class="muted" style="margin-top:0">Sign in to continue</p>
      <label class="f">Username<input v-model="username" autofocus autocomplete="username"></label><br>
      <label class="f">Password<input v-model="password" type="password" autocomplete="current-password"></label><br>
      <button class="btn btn-primary" style="width:100%" :disabled="busy">Login</button>
      <p class="muted" style="font-size:12px">First time: admin / admin123</p>
    </form>
    <div class="toasts"><div v-for="t in useToasts().value" :key="t.id" class="toast" :class="t.type">{{ t.msg }}</div></div>
  </div>
</template>
