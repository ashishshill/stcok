<script setup lang="ts">
// Product barcode label printing
const items = ref<any[]>([]); const size = ref('medium'); const showPrice = ref(true); const showName = ref(true)
const SIZES: Record<string, { label: string; w: string; h: number }> = { small: { label: 'Small 38×25 mm', w: '38mm', h: 22 }, medium: { label: 'Medium 50×30 mm', w: '50mm', h: 30 }, large: { label: 'Large 70×40 mm', w: '70mm', h: 40 } }
function add(v: any) { const ex = items.value.find(i => i.variant_id === v.variant_id); if (ex) ex.copies++; else items.value.push({ ...v, copies: 1 }) }
const code = (v: any) => v.barcode || v.sku || String(v.variant_id)
const labels = computed(() => items.value.flatMap(i => Array.from({ length: Math.max(0, Number(i.copies) || 0) }, () => i)))
const print = () => window.print()
</script>
<template>
  <div>
    <div class="page-head no-print"><h1>Barcode Labels</h1><button class="btn btn-primary" :disabled="!labels.length" @click="print">Print {{ labels.length }} label(s)</button></div>
    <div class="card no-print">
      <div class="row"><div style="flex:1;min-width:260px"><ProductPicker placeholder="Search product / SKU to add…" @pick="add" /></div>
        <label class="f">Label size<select v-model="size"><option v-for="(s, k) in SIZES" :key="k" :value="k">{{ s.label }}</option></select></label>
        <label class="chk"><input v-model="showName" type="checkbox"> Name</label><label class="chk"><input v-model="showPrice" type="checkbox"> Price</label></div>
      <div class="tbl-wrap" style="margin-top:10px"><table class="tbl"><thead><tr><th>Product</th><th>Variation</th><th>Code</th><th class="r">Copies</th><th></th></tr></thead>
        <tbody><tr v-for="(i, k) in items" :key="i.variant_id"><td>{{ i.name }}</td><td>{{ i.color }} {{ i.size }}</td><td>{{ code(i) }}</td><td class="r"><input v-model.number="i.copies" type="number" min="0" style="width:70px"></td><td><button class="btn btn-sm btn-danger" @click="items.splice(k, 1)">✕</button></td></tr>
          <tr v-if="!items.length"><td colspan="5" class="empty">Add products to print labels. Barcode is Code 128 using the barcode, or SKU if there is no barcode.</td></tr></tbody></table></div>
    </div>
    <div class="label-sheet"><div v-for="(l, k) in labels" :key="k" class="label" :style="{ width: SIZES[size].w }">
      <div v-if="showName" class="ln">{{ l.name }}</div><div class="lm">{{ [l.color, l.size && 'Size ' + l.size].filter(Boolean).join(' · ') }}</div>
      <BarcodeSvg :value="code(l)" :height="SIZES[size].h" /><div class="lc">{{ code(l) }}</div><div v-if="showPrice" class="lp">{{ money(l.price) }}</div></div></div>
  </div>
</template>
<style scoped>
.label-sheet { display: flex; flex-wrap: wrap; gap: 4px; }
.label { border: 1px dashed #bbb; padding: 2mm; background: #fff; font-size: 8pt; text-align: center; overflow: hidden; break-inside: avoid; }
.ln { font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .lm { font-size: 7pt; } .lc { font-size: 7pt; letter-spacing: 1px; } .lp { font-weight: 700; font-size: 9pt; }
@media print { .label { border: 0; border-bottom: 1px dotted #ccc; } .label-sheet { gap: 1mm; } }
</style>
