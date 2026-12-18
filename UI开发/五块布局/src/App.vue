<script setup>
import Workbench from '../../../test/cs/source/Workbench.vue'
import metadata from '../package.json'
</script>

<template>
  <Workbench edition="local" :version="metadata.version" />
</template>
