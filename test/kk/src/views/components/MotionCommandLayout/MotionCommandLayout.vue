<script src="./MotionCommandLayout.js"></script>

<template>
  <div class="motion-command-layout" role="group" aria-label="运动控制控件位置预览">
    <div
      v-for="row in rows"
      :key="row.name"
      class="motion-command-row"
      :class="`motion-command-row--${row.name}`"
      :style="{ gridTemplateColumns: row.columns }"
      role="group"
      :aria-label="row.label"
    >
      <div
        v-for="cell in row.cells"
        :key="cell.name"
        class="motion-command-cell"
        :class="`motion-command-cell--${cell.type}`"
        role="group"
        :aria-label="cell.value ? `${cell.name}，${cell.value}` : cell.name"
      >
        <span class="motion-command-name">{{ cell.name }}</span>
        <span v-if="cell.value" class="motion-command-value">{{ cell.value }}</span>
      </div>
    </div>
  </div>
</template>

<style src="./MotionCommandLayout.css"></style>
