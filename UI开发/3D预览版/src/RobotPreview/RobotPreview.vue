<script src="./RobotPreview.js"></script>

<template>
  <section class="robot-preview-card" aria-label="三维预览">
    <header class="robot-preview-header" :style="{ '--progress': (status.point_progress?.percent ?? 0) + '%' }">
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
        <span v-if="!pose && !error">{{ status.simulation === false ? '尚未收到实机姿态' : '正在加载预览' }}</span>
        <canvas ref="canvas" aria-label="机械臂装配体" :class="{ locked }"
                :style="{ visibility: pose ? 'visible' : 'hidden' }"
                :title="locked ? '点击视角已锁定可解锁，双击复位' : '拖动旋转，滚轮缩放，双击复位并锁定'"
                @pointerdown="start" @pointermove="drag" @wheel.prevent="scale" @dblclick="reset" />
        <span v-if="error">{{ error }}</span>
      </div>
      <div class="robot-preview-readout" aria-label="七通道软件行程">
        <div v-for="item in readings" :key="item.label" class="travel" tabindex="0"
             :class="{ outside: item.outside }">
          <b>{{ item.label }}</b> {{ item.text }}
          <i v-if="item.position !== null" :style="{ left: item.position + '%' }"></i>
          <small>{{ item.outside ? '超出范围 · ' : '' }}{{ item.range }}</small>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped src="./RobotPreview.css"></style>
