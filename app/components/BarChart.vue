<script setup lang="ts">
import { computed } from 'vue'
// Simple SVG bar chart: <BarChart :items="[{label:'1 Jan', value:100}]" />
const props = withDefaults(defineProps<{ items: { label: string; value: number }[]; height?: number; color?: string }>(), { height: 200, color: '#2563eb' })
const W = 720, padL = 46, padB = 24, padT = 8
const H = computed(() => props.height)
const max = computed(() => { const m = Math.max(0, ...props.items.map(i => i.value)); if (m <= 0) return 1; const p = Math.pow(10, Math.floor(Math.log10(m))); return Math.ceil(m / p) * p })
const plotH = computed(() => H.value - padB - padT)
const bw = computed(() => (W - padL - 6) / Math.max(1, props.items.length))
const every = computed(() => Math.ceil(props.items.length / 10))
const ticks = computed(() => [0, 0.25, 0.5, 0.75, 1].map(t => ({ v: max.value * t, y: padT + plotH.value - t * plotH.value })))
const short = (n: number) => n >= 1e6 ? +(n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? +(n / 1e3).toFixed(1) + 'k' : String(Math.round(n))
const hasData = computed(() => props.items.some(i => i.value > 0))
</script>
<template>
  <svg :viewBox="`0 0 ${W} ${H}`" style="width:100%;height:auto;display:block" role="img">
    <g v-for="t in ticks" :key="t.y">
      <line :x1="padL" :x2="W" :y1="t.y" :y2="t.y" stroke="#e5e7eb" />
      <text :x="padL - 6" :y="t.y + 3" font-size="10" text-anchor="end" fill="#6b7280">{{ short(t.v) }}</text>
    </g>
    <g v-for="(it, i) in items" :key="i">
      <rect :x="padL + i * bw + bw * 0.15" :y="padT + plotH - (it.value / max) * plotH" :width="bw * 0.7" :height="(it.value / max) * plotH" :fill="color" rx="1"><title>{{ it.label }}: {{ it.value.toLocaleString() }}</title></rect>
      <text v-if="i % every === 0" :x="padL + i * bw + bw / 2" :y="H - 8" font-size="10" text-anchor="middle" fill="#6b7280">{{ it.label }}</text>
    </g>
    <text v-if="!hasData" :x="W / 2" :y="H / 2" font-size="13" text-anchor="middle" fill="#9ca3af">No sales yet</text>
  </svg>
</template>
