<script setup>
import Workbench from '../../shared/workbench/Workbench.vue'
import metadata from './package.json'
</script>

<template>
  <Workbench edition="ros2" :version="metadata.version" />
</template>
