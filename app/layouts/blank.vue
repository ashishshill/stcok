<template><div><slot /><div class="toasts no-print"><div v-for="t in useToasts().value" :key="t.id" class="toast" :class="t.type">{{ t.msg }}</div></div></div></template>
