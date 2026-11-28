<script setup lang="ts">
// Variant search box. Emits 'pick' with the variant row from /api/lookup/variants.
// Typing a barcode/SKU and pressing Enter (barcode scanners do this) picks an exact match instantly.
const props = withDefaults(defineProps<{ placeholder?: string; autofocus?: boolean }>(), { placeholder: 'Search product / SKU / scan barcode…' })
const emit = defineEmits<{ pick: [v: any] }>()
const q = ref(''); const results = ref<any[]>([]); const show = ref(false); const hi = ref(0); const input = ref<HTMLInputElement>()
let timer: any
watch(q, (v) => { clearTimeout(timer); if (!v.trim()) { results.value = []; return } timer = setTimeout(async () => { results.value = await api('/api/lookup/variants?q=' + encodeURIComponent(v), { silent: true }); hi.value = 0; show.value = true }, 180) })
function pick(v: any) { emit('pick', v); q.value = ''; results.value = []; show.value = false; input.value?.focus() }
async function enter() {
  const s = q.value.trim(); if (!s) return
  clearTimeout(timer)
  const ex: any[] = await api('/api/lookup/variants?exact=1&q=' + encodeURIComponent(s), { silent: true })
  if (ex.length === 1) return pick(ex[0])
  if (ex.length > 1) { results.value = ex; show.value = true; return }
  if (results.value[hi.value]) pick(results.value[hi.value])
}
function key(e: KeyboardEvent) {
  if (e.key === 'ArrowDown') { hi.value = Math.min(hi.value + 1, results.value.length - 1); e.preventDefault() }
  else if (e.key === 'ArrowUp') { hi.value = Math.max(hi.value - 1, 0); e.preventDefault() }
  else if (e.key === 'Escape') show.value = false
}
const hide = () => { setTimeout(() => { show.value = false }, 150) }
onMounted(() => { if (props.autofocus) input.value?.focus() })
defineExpose({ focus: () => input.value?.focus() })
</script>
<template>
  <div class="picker">
    <input ref="input" v-model="q" :placeholder="placeholder" style="width:100%" @keydown.enter.prevent="enter" @keydown="key" @focus="show = results.length > 0" @blur="hide">
    <div v-if="show && results.length" class="dd">
      <div v-for="(v, i) in results" :key="v.variant_id" :class="{ hi: i === hi }" @mousedown.prevent="pick(v)">
        <b>{{ v.name }}</b> <span class="muted">{{ v.color }} {{ v.size ? '· ' + v.size : '' }} · {{ v.sku }}</span>
        <span style="float:right">{{ money(v.price) }} · <span :class="v.available <= 0 ? 'bad' : ''">stock {{ v.available }}</span></span>
      </div>
    </div>
  </div>
</template>
