<script setup>
import Workbench from './workbench/Workbench.vue'
import metadata from './package.json'
</script>

<template>
  <Workbench edition="local" backend-name="Rust后端" :version="metadata.version" />
</template>
