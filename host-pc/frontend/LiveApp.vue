<script setup>
import Workbench from '../../shared/workbench/Integrated/Integrated.vue'
import metadata from './package.json'
</script>

<template>
  <Workbench edition="local" :version="metadata.version" />
</template>
