<script src="./JointSliderPanel.js"></script>

<template>
  <section class="joint-slider-panel" aria-label="第四块关节滑动控制">
    <header class="joint-slider-heading">
      <span>关节滑动控制</span>
      <span class="joint-slider-caption">J1-J7 · 本地预览</span>
    </header>

    <div class="joint-slider-list">
      <label v-for="joint in joints" :key="joint.index" class="joint-slider-row">
        <span class="joint-slider-name">J{{ joint.index }}</span>
        <input
          v-model.number="joint.value"
          class="joint-slider-range"
          type="range"
          :min="joint.min"
          :max="joint.max"
          step="0.1"
          :aria-label="'J' + joint.index + '滑动条'"
          @change="preview(joint)"
        >
        <output class="joint-slider-value">{{ formatValue(joint) }}{{ joint.unit }}</output>
      </label>
    </div>
  </section>
</template>

<style src="./JointSliderPanel.css"></style>
