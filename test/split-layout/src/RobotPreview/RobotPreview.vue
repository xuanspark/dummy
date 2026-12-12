<script src="./RobotPreview.js"></script>

<template>
  <section class="robot-preview-card" aria-label="三维预览">
    <header class="robot-preview-header">
      <div>
        <strong>3D预览</strong>
        <small>跟随关节状态</small>
      </div>
      <span class="robot-preview-status">{{ statusText }}</span>
    </header>
    <div class="robot-preview-stage">
      <div ref="stage" class="model-stage">
        <canvas ref="canvas" aria-label="机械臂装配体，拖动旋转，双击复位" title="拖动旋转，双击复位"
                @pointerdown="start" @pointermove="drag" @dblclick="reset" />
        <span v-if="error">{{ error }}</span>
      </div>
      <div class="robot-preview-readout">
        <span v-for="(value, index) in joints" :key="index">J{{ index + 1 }} {{ value.toFixed(1) }}°</span>
      </div>
    </div>
  </section>
</template>

<style scoped src="./RobotPreview.css"></style>
