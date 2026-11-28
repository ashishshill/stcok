<script setup lang="ts">
// <ExportBar :rows="rows" :cols="[{key,label}]" filename="sales" /> -> CSV / Excel / PDF(print) buttons
const props = defineProps<{ rows: any[]; cols: Col[]; filename: string }>()
const stamp = () => props.filename + '-' + todayStr()
const print = () => window.print()
</script>
<template>
  <span class="actions no-print">
    <button class="btn btn-sm" @click="exportCsv(stamp(), cols, rows)">CSV</button>
    <button class="btn btn-sm" @click="exportExcel(stamp(), cols, rows)">Excel</button>
    <button class="btn btn-sm" @click="print">PDF / Print</button>
  </span>
</template>
