<script setup lang="ts">
// Code 128-B barcode as SVG (no library). <BarcodeSvg value="VS-000001" :height="40" />
const props = withDefaults(defineProps<{ value: string; height?: number }>(), { height: 40 })
const P = '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112'.split(' ')
const bars = computed(() => {
  const text = String(props.value || '').replace(/[^\x20-\x7e]/g, '?')
  const codes = [104, ...[...text].map(c => c.charCodeAt(0) - 32)]
  const sum = codes.reduce((a, c, i) => a + (i === 0 ? c : c * i), 0) % 103
  codes.push(sum, 106)
  let x = 10; const rects: { x: number; w: number }[] = []
  for (const c of codes) { let bar = true; for (const d of P[c]) { const w = Number(d); if (bar) rects.push({ x, w }); x += w; bar = !bar } }
  return { rects, width: x + 10 }
})
</script>
<template>
  <svg :viewBox="`0 0 ${bars.width} ${height}`" preserveAspectRatio="none" style="width:100%;display:block" :style="{ height: height + 'px' }"><rect x="0" y="0" :width="bars.width" :height="height" fill="#fff" /><rect v-for="(r, i) in bars.rects" :key="i" :x="r.x" y="0" :width="r.w" :height="height" fill="#000" /></svg>
</template>
