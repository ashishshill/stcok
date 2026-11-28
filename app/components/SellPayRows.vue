<script setup lang="ts">
// v-model = [{method, amount}] ; total = amount to be paid
const props = defineProps<{ modelValue: any[]; total: number; kindLabel?: string }>()
const app = useApp(); const rows = props.modelValue
const paid = computed(() => rows.reduce((a, r) => a + (Number(r.amount) || 0), 0))
const due = computed(() => props.total - paid.value)
const add = () => rows.push({ method: app.value.payment_methods[0] || 'cash', amount: 0 })
const full = () => { rows.splice(0, rows.length, { method: 'cash', amount: Math.max(0, props.total) }) }
const none = () => rows.splice(0, rows.length, { method: 'cash', amount: 0 })
</script>
<template>
  <div>
    <div v-for="(r, i) in rows" :key="i" class="row" style="margin-bottom:4px">
      <select v-model="r.method"><option v-for="m in app.payment_methods" :key="m" :value="m">{{ label(m) }}</option></select>
      <input v-model.number="r.amount" type="number" min="0" style="width:120px">
      <button v-if="rows.length > 1" class="btn btn-sm btn-danger" @click="rows.splice(i, 1)">✕</button>
    </div>
    <div class="row"><button class="btn btn-sm" @click="add">+ Split payment</button><button class="btn btn-sm" @click="full">Full cash</button><button class="btn btn-sm" @click="none">Full due</button></div>
    <div style="margin-top:6px">{{ kindLabel || 'Paid' }}: <b>{{ money(paid) }}</b> · <span :class="due > 0.01 ? 'bad' : due < -0.01 ? 'warn' : 'ok'">{{ due < -0.01 ? 'Overpaid ' + money(-due) : 'Due ' + money(due) }}</span></div>
  </div>
</template>
