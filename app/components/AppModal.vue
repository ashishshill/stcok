<script setup lang="ts">
defineProps<{ modelValue: boolean; title?: string; wide?: boolean }>()
const emit = defineEmits(['update:modelValue'])
</script>
<template>
  <div v-if="modelValue" class="modal-bg no-print" @mousedown.self="emit('update:modelValue', false)">
    <div class="modal" :class="{ wide }">
      <div class="modal-head"><h2>{{ title }}</h2><button class="btn btn-sm" @click="emit('update:modelValue', false)">✕</button></div>
      <slot />
    </div>
  </div>
</template>
