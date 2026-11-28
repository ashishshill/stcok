<script setup lang="ts">
// v-model = reactive {id,name,phone,address,save}. Search existing customers or type new details.
const props = defineProps<{ modelValue: any; saveDefault?: boolean }>()
const c = props.modelValue
const q = ref(''); const list = ref<any[]>([]); const show = ref(false); let t: any
watch(q, v => { clearTimeout(t); if (!v.trim()) { list.value = []; return } t = setTimeout(async () => { list.value = await api('/api/lookup/customers?q=' + encodeURIComponent(v), { silent: true }); show.value = true }, 200) })
function pick(x: any) { Object.assign(c, { id: x.id, name: x.name, phone: x.phone, address: x.address, save: false }); q.value = ''; show.value = false }
const hide = () => { setTimeout(() => { show.value = false }, 150) }
function clear() { Object.assign(c, { id: null, name: '', phone: '', address: '', save: !!props.saveDefault }) }
</script>
<template>
  <div>
    <div class="picker">
      <input v-model="q" placeholder="Search customer by name / phone (or leave blank for walk-in)" style="width:100%" @blur="hide">
      <div v-if="show && list.length" class="dd"><div v-for="x in list" :key="x.id" @mousedown.prevent="pick(x)"><b>{{ x.name }}</b> <span class="muted">{{ x.phone }}</span><span v-if="x.due > 0" class="bad" style="float:right">due {{ money(x.due) }}</span></div></div>
    </div>
    <div class="form-grid" style="margin-top:8px">
      <label class="f">Name<input v-model="c.name"></label>
      <label class="f">Phone<input v-model="c.phone"></label>
      <label class="f">Address<input v-model="c.address"></label>
    </div>
    <div class="row" style="margin-top:6px">
      <span v-if="c.id" class="badge info">Existing customer #{{ c.id }}</span>
      <label v-else class="chk"><input v-model="c.save" type="checkbox"> Save as customer</label>
      <button v-if="c.id || c.name || c.phone" class="btn btn-sm" @click="clear">Clear / walk-in</button>
    </div>
  </div>
</template>
