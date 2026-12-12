<script src="./TeachPanel.js"></script>

<template>
  <section class="board-teach" aria-label="离线示教编程">
    <div v-if="status.teaching" class="drag-sample">
      <label>模拟拖动
        <select :value="axis" aria-label="模拟拖动关节" @change="chooseAxis">
          <option v-for="n in 7" :key="n" :value="n - 1">J{{ n }}</option>
        </select>
      </label>
      <input type="range" aria-label="模拟拖动目标" :min="limits[0]" :max="limits[1]"
             :step="axis === 6 ? 1 : 0.1" :value="value" :disabled="blocked" @input="drag" />
      <output>{{ value.toFixed(1) }}{{ axis === 6 ? '%' : '°' }}</output>
      <button class="button" :disabled="bench.state.busy" @click="leave">结束采点</button>
    </div>
    <Teach :bench="editor" />
    <dialog ref="draftDialog" class="origin-choice" aria-labelledby="draft-title" @close="resolveDraft">
      <h3 id="draft-title">{{ draftQuestion?.title }}</h3>
      <p>{{ draftQuestion?.message }}</p>
      <footer>
        <button autofocus @click="draftDialog.close('cancel')">取消</button>
        <button class="confirm-remove" @click="draftDialog.close('continue')">放弃修改并继续</button>
      </footer>
    </dialog>
  </section>
</template>

<style src="./TeachPanel.css"></style>
