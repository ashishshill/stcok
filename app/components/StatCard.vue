<script setup lang="ts">defineProps<{ label: string; value: string | number; sub?: string; tone?: string }>()</script>
<template><div class="stat" :class="tone"><div class="l">{{ label }}</div><div class="v">{{ value }}</div><div v-if="sub" class="s">{{ sub }}</div></div></template>
