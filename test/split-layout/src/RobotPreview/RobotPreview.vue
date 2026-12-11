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
      <svg viewBox="0 0 300 180" role="img" aria-label="机械臂三维预览">
        <defs>
          <linearGradient id="robot-link-gradient" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#74b7e6" />
            <stop offset="1" stop-color="#2e75ad" />
          </linearGradient>
          <radialGradient id="robot-joint-gradient" cx="35%" cy="30%">
            <stop offset="0" stop-color="#eaf7ff" />
            <stop offset="1" stop-color="#3d88bd" />
          </radialGradient>
        </defs>
        <ellipse cx="150" cy="151" rx="58" ry="14" class="robot-shadow" />
        <ellipse cx="150" cy="143" rx="28" ry="9" class="robot-base" />
        <g class="robot-links">
          <line v-for="segment in segments" :key="segment.index" :x1="segment.start.x" :y1="segment.start.y" :x2="segment.end.x" :y2="segment.end.y" :class="['robot-link', `robot-link-${segment.index + 1}`]" />
        </g>
        <g class="robot-joints">
          <circle v-for="joint in jointLabels" :key="joint.name" :cx="joint.x" :cy="joint.y" r="7" class="robot-joint" />
          <text v-for="joint in jointLabels" :key="`${joint.name}-label`" :x="joint.x + 9" :y="joint.y - 7" class="robot-label">{{ joint.name }}</text>
        </g>
        <path :d="`M ${points.at(-1).x - 7} ${points.at(-1).y} h 14 M ${points.at(-1).x - 5} ${points.at(-1).y + 4} h 10`" class="robot-gripper" />
      </svg>
      <div class="robot-preview-readout">
        <span v-for="(value, index) in joints" :key="index">J{{ index + 1 }} {{ value.toFixed(1) }}°</span>
      </div>
    </div>
  </section>
</template>

<style scoped src="./RobotPreview.css"></style>
