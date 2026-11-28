<script setup lang="ts">
// Cart editor used by POS, new order and order edit. v-model = array of {variant_id,name,color,size,sku,qty,price,available}
const props = defineProps<{ modelValue: any[]; preorder?: boolean }>()
const emit = defineEmits(['update:modelValue'])
const items = computed({ get: () => props.modelValue, set: v => emit('update:modelValue', v) })
function add(v: any) {
  const ex = items.value.find(i => i.variant_id === v.variant_id)
  if (!props.preorder && v.available <= 0 && !ex) return toast(`"${v.name}" ${v.size} is out of stock`, 'err')
  if (ex) { if (!props.preorder && ex.qty + 1 > ex.available) return toast('Not enough stock', 'err'); ex.qty++ }
  else items.value = [...items.value, { variant_id: v.variant_id, name: v.name, color: v.color, size: v.size, sku: v.sku, qty: 1, price: v.price, available: v.available }]
}
function clamp(i: any) { i.qty = Math.max(1, Math.floor(Number(i.qty) || 1)); if (!props.preorder && i.qty > i.available) { i.qty = Math.max(1, i.available); toast(`Only ${i.available} in stock`, 'err') } }
const remove = (idx: number) => { items.value = items.value.filter((_, i) => i !== idx) }
</script>
<template>
  <div>
    <ProductPicker autofocus @pick="add" />
    <div class="tbl-wrap" style="margin-top:8px">
      <table class="tbl">
        <thead><tr><th>Product</th><th>Color</th><th>Size</th><th style="width:80px">Qty</th><th style="width:110px">Price</th><th class="r">Amount</th><th></th></tr></thead>
        <tbody>
          <tr v-for="(i, idx) in items" :key="i.variant_id">
            <td>{{ i.name }}<div class="muted" style="font-size:12px">{{ i.sku }} · stock {{ i.available }}</div></td><td>{{ i.color }}</td><td>{{ i.size }}</td>
            <td><input v-model.number="i.qty" type="number" min="1" style="width:70px" @change="clamp(i)"></td>
            <td><input v-model.number="i.price" type="number" min="0" style="width:100px"></td>
            <td class="r">{{ money(i.qty * i.price) }}</td><td><button class="btn btn-sm btn-danger" @click="remove(idx)">✕</button></td>
          </tr>
          <tr v-if="!items.length"><td colspan="7" class="empty">Search or scan a product to add it</td></tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
