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
      <svg :viewBox="viewBox" preserveAspectRatio="xMidYMid meet" role="img" aria-label="机械臂三维预览">
        <defs>
          <radialGradient id="robot-joint-gradient" cx="35%" cy="30%">
            <stop offset="0" stop-color="#eaf7ff" />
            <stop offset="1" stop-color="#3d88bd" />
          </radialGradient>
        </defs>
        <ellipse cx="150" cy="153" rx="28" ry="7" class="robot-shadow" />
        <rect x="128" y="144" width="44" height="11" rx="5" class="robot-base" />
        <ellipse cx="150" cy="144" rx="22" ry="6" class="robot-base" />
        <g class="robot-links">
          <g v-for="segment in segments" :key="segment.index">
            <path :d="`M${segment.start.x} ${segment.start.y} L${segment.end.x} ${segment.end.y}`"
                  class="robot-link" />
            <path :d="`M${segment.start.x} ${segment.start.y} L${segment.end.x} ${segment.end.y}`"
                  class="robot-highlight" />
          </g>
        </g>
        <path :transform="toolTransform" :d="gripperPath" class="robot-gripper" />
        <g class="robot-joints">
          <circle v-for="joint in jointLabels" :key="joint.name" :cx="joint.x" :cy="joint.y" r="7" class="robot-joint" />
          <path v-for="joint in jointLabels" :key="joint.name + '-rotation'"
                :transform="`translate(${joint.x} ${joint.y}) rotate(${joint.angle})`"
                d="M0 -6 V-8" stroke="#154568" stroke-width="1.6" stroke-linecap="round" />
          <text v-for="joint in jointLabels" :key="`${joint.name}-label`" :x="joint.x" :y="joint.y" class="robot-label">{{ joint.name }}</text>
        </g>
      </svg>
      <div class="robot-preview-readout">
        <span v-for="(value, index) in joints" :key="index">J{{ index + 1 }} {{ value.toFixed(1) }}°</span>
      </div>
    </div>
  </section>
</template>

<style scoped src="./RobotPreview.css"></style>
