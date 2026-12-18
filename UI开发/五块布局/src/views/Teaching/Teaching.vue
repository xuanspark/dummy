<script src="./Teaching.js"></script>

<template>
  <section class="teaching-page" aria-label="示教控制布局区域">
    <div class="teaching-layout">
      <aside class="teaching-panel teaching-sidebar" aria-label="示教程序列表">
        <header class="teaching-sidebar-header">
          <strong>示教程序</strong>
          <div class="teaching-program-actions">
            <button type="button" class="teaching-program-create" @click="createProgram">
              新建
            </button>
            <button
              type="button"
              class="teaching-program-delete"
              :disabled="!currentProgram"
              :title="currentProgram ? `删除当前程序：${currentProgram.name}` : '暂无可删除的程序'"
              @click="removeProgram"
            >
              删除
            </button>
          </div>
        </header>
        <div ref="programList" class="teaching-program-list">
          <button
            v-for="(program, index) in programs"
            :key="program.id"
            type="button"
            class="teaching-program-item"
            :aria-current="index === activeProgram ? 'true' : undefined"
            @click="selectProgram(index)"
          >
            <span class="teaching-program-number">{{ formatIndex(index) }}</span>
            <span class="teaching-program-copy">
              <b>{{ program.name }}</b>
              <small>{{ program.points.length }} 个点位</small>
            </span>
            <span class="teaching-program-state" :class="{ 'is-dirty': program.dirty }">
              {{ program.dirty ? '未保存' : '已保存' }}
            </span>
          </button>
        </div>
        <footer class="teaching-sidebar-footer">
          <button type="button" class="teaching-mini-button" @click="importProgram">导入</button>
          <button type="button" class="teaching-mini-button" :disabled="!currentProgram" @click="exportProgram">导出</button>
        </footer>
      </aside>

      <div class="teaching-column" aria-label="示教编辑区域" @input="markEdited">
        <section class="teaching-panel teaching-panel-first" aria-label="程序标题、示教操作与示教模式">
          <div class="teaching-title-group">
            <span class="teaching-title-icon" aria-hidden="true">◆</span>
            <label class="teaching-program-name">
              <span>程序</span>
              <input v-if="currentProgram" v-model="currentProgram.name" name="program-name" type="text" aria-label="程序名称">
              <input v-else name="program-name" type="text" value="" aria-label="程序名称" disabled>
            </label>
          </div>
          <button type="button" class="teaching-action teaching-action--warning" :disabled="!currentProgram && !teaching" @click="toggleTeaching">
            <b>{{ teaching ? 'TEACH OFF' : 'TEACH ON' }}</b>
            <span>{{ teaching ? '退出示教' : '进入示教' }}</span>
          </button>
          <div class="teaching-mode-group" aria-label="示教模式">
            <button
              type="button"
              :disabled="!teaching"
              :aria-pressed="teaching && mode === 'edit'"
              @click="setMode('edit')"
            >
              <b>EDIT</b><span>编辑示教</span>
            </button>
            <button
              type="button"
              :disabled="!teaching"
              :aria-pressed="teaching && mode === 'drag'"
              @click="setMode('drag')"
            >
              <b>DRAG</b><span>拖动示教</span>
            </button>
          </div>
          <div class="teaching-save-group" aria-label="程序保存操作">
            <button type="button" class="teaching-action" :disabled="!teaching" @click="saveProgram">
              <b>SAVE</b><span>保存程序</span>
            </button>
            <button
              type="button"
              class="teaching-action teaching-action--danger"
              :disabled="!teaching"
              @click="finishTeaching"
            >
              <b>FINISH</b><span>结束并休息</span>
            </button>
          </div>
          <button type="button" class="teaching-playback-button" :disabled="!teaching" @click="runProgram">
            <b>PLAY</b><span>回放程序</span>
          </button>
        </section>

        <section v-if="currentProgram" class="teaching-panel teaching-panel-main" aria-label="示教点位编辑表">
          <div class="teaching-table-wrap">
            <table class="teaching-point-table">
              <thead>
                <tr>
                  <th>点位</th>
                  <th v-for="axis in 6" :key="axis">J{{ axis }}<small>°</small></th>
                  <th>手爪<small>%</small></th>
                  <th>停留<small>ms</small></th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(point, index) in points" :key="point.id" :class="{ 'is-selected': selectedPoint === index }" @click="selectedPoint = index">
                  <td><button type="button" class="teaching-point-index">{{ formatIndex(index) }}</button></td>
                  <td v-for="axis in 6" :key="axis">
                    <input v-model.number="point.joints[axis - 1]" :name="`point-${index + 1}-j${axis}`" type="number" step="0.1" :aria-label="`第${index + 1}点 J${axis}`">
                  </td>
                  <td>
                    <input v-model.number="point.hand" :name="`point-${index + 1}-hand`" type="number" min="0" max="100" step="1" aria-label="手爪开度">
                  </td>
                  <td>
                    <input v-model.number="point.dwell" :name="`point-${index + 1}-dwell`" type="number" min="0" step="1" aria-label="停留时间">
                  </td>
                  <td class="teaching-point-actions">
                    <button type="button" title="执行点位" @click.stop="runPoint()">▶</button>
                    <button type="button" class="teaching-copy-point" title="复制点位" aria-label="复制点位" @click.stop="copyPoint(index)">⧉</button>
                    <button type="button" title="删除点位" :disabled="points.length <= 1" @click.stop="removePoint(index)">×</button>
                  </td>
                </tr>
                <tr>
                  <td colspan="10" class="teaching-add-row">
                    <button type="button" @click="addPoint">＋ 新增点位</button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="teaching-point-properties">
            <span>当前点位 {{ formatIndex(selectedPoint) }}</span>
            <label>速度<input v-model.number="currentPoint.speed" name="point-speed" type="number" min="0.1" max="100" step="0.1"></label>
            <label>备注<input v-model="currentProgram.note" name="program-note" type="text" placeholder="程序备注"></label>
            <div class="teaching-playback-inline" aria-label="程序回放设置">
              <label>循环<input v-model.number="playback.loops" name="playback-loops" type="number" min="1" max="999"></label>
              <label>倍率<input v-model.number="playback.speed" name="playback-speed" type="number" min="0.1" max="3" step="0.1"></label>
              <label>起点
                <select v-model.number="playback.start" name="playback-start">
                  <option v-for="(_, index) in points" :key="index" :value="index">{{ formatIndex(index) }}</option>
                </select>
              </label>
              <span class="teaching-playback-state" role="status">{{ statusMessage }}</span>
            </div>
          </div>
        </section>
        <div v-else class="teaching-empty" role="status">
          <strong>暂无示教程序</strong>
          <span>点击左侧「新建」开始编辑</span>
        </div>
      </div>
    </div>
  </section>
</template>
