<script src="./RobotPreview.js"></script>

<template>
  <section class="robot-preview-card" aria-label="三维预览">
    <header class="robot-preview-header">
      <div>
        <strong>3D预览</strong>
        <div class="view-modes" role="group" aria-label="取景范围">
          <button class="view-lock" :aria-pressed="closeUp" title="休息和工作姿态" @click="switchView(true)">近景</button>
          <button class="view-lock" :aria-pressed="!closeUp" title="查看完整运动范围" @click="switchView(false)">全景</button>
        </div>
        <button class="view-lock" :aria-pressed="locked" @click="toggleLock">
          {{ locked ? '视角已锁定' : '锁定当前视角' }}
        </button>
      </div>
      <span class="robot-preview-status">{{ statusText }}</span>
    </header>
    <div class="robot-preview-stage">
      <div ref="stage" class="model-stage">
        <span v-if="bench.state.status.stale && !bench.state.status.joints_deg">等待设备有效反馈</span>
        <canvas ref="canvas" aria-label="机械臂装配体" :class="{ locked }"
                :style="{ visibility: bench.state.status.stale && !bench.state.status.joints_deg ? 'hidden' : 'visible' }"
                :title="locked ? '点击视角已锁定可解锁，双击复位' : '拖动旋转，滚轮缩放，双击复位并锁定'"
                @pointerdown="start" @pointermove="drag" @wheel.prevent="scale" @dblclick="reset" />
        <span v-if="error">{{ error }}</span>
      </div>
      <div v-if="bench.state.status.simulation" class="robot-preview-readout">
        <span v-for="(value, index) in joints" :key="index">J{{ index + 1 }} {{ value.toFixed(1) }}°</span>
      </div>
    </div>
  </section>
</template>

<style scoped src="./RobotPreview.css"></style>
