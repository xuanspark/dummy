<script setup>
import Workbench from '../../shared/workbench/Workbench.vue'
import metadata from './package.json'
</script>

<template>
  <Workbench edition="local" :version="metadata.version" />
</template>
