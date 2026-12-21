<script setup>
const selection = defineModel({ type: String, required: true })

defineProps({
  nodes: { type: Array, required: true },
  includeReference: Boolean,
})
</script>

<template>
  <select v-model="selection" class="motion-command-select">
    <option value="all">ALL</option>
    <option v-if="includeReference" value="0">REF</option>
    <option v-for="node in nodes" :key="node" :value="String(node)">J{{ node }}</option>
  </select>
</template>
