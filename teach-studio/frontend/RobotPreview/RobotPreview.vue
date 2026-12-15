<script src="./RobotPreview.js"></script>

<template>
  <section class="robot-preview-card" aria-label="三维预览">
    <header class="robot-preview-header">
      <strong>3D预览</strong>
      <span>{{ statusText }}</span>
      <button type="button" :aria-pressed="locked" @click="toggleLock">{{ locked ? '解锁视角' : '锁定视角' }}</button>
    </header>
    <div ref="stage" class="model-stage">
      <span v-if="!pose && !error">{{ statusText }}</span>
      <canvas ref="canvas" :class="{ locked }" :style="{ visibility: pose ? 'visible' : 'hidden' }" @pointerdown="start" @pointermove="drag" @wheel.prevent="scale" @dblclick="reset" />
      <span v-if="error">{{ error }}</span>
    </div>
    <div class="robot-preview-readout">
      <div v-for="item in readings" :key="item.label" class="travel" tabindex="0" :class="{ outside: item.outside }" :title="item.range">
        <b>{{ item.label }}</b> {{ item.text }}
      </div>
    </div>
  </section>
</template>

<style scoped src="./RobotPreview.css"></style>
