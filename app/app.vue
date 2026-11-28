<template><NuxtLayout><NuxtPage /></NuxtLayout></template>
<script setup lang="ts">
onMounted(() => { if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {}) })
</script>
