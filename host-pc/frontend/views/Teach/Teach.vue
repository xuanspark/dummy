<script src="./Teach.js"></script>

<template>
  <section aria-label="示教控制面板">
    <div class="teach-toolbar">
      <button class="matrix-command" :disabled="!canTeach || state.status.teaching" @click="executeCommand('!TEACH_ON')"><span>进入示教</span><code>!TEACH_ON</code></button>
      <button class="matrix-command" :disabled="!canTeach || !state.status.teaching" @click="executeCommand('!TEACH_OFF')"><span>退出示教</span><code>!TEACH_OFF</code></button>
      <button class="matrix-command" :disabled="state.busy" @click="newProgram()"><span>新建示教程序</span><small>创建空白程序</small></button>
      <div class="matrix-cell teach-modes">
        <button :class="{ selected: editorMode === 'drag' }" @click="editorMode = 'drag'">拖动示教</button>
        <button :class="{ selected: editorMode === 'edit' }" @click="editorMode = 'edit'">编辑示教</button>
      </div>
      <div class="teach-actions matrix-cell">
        <span class="draft-state">{{ dirty ? '有未保存修改' : program.id ? '已保存' : '新程序' }}</span>
        <button class="command-button" :disabled="state.busy || !state.status.teaching || !state.status.connected" @click="record">记录当前位置</button>
        <button class="command-button" :disabled="state.busy" @click="save">保存程序</button>
        <button class="command-button primary" :disabled="!canRun || !program.points.length" @click="run">执行程序</button>
      </div>
    </div>
    <div class="teach-workspace">
      <aside class="program-sidebar" aria-label="示教程序列表">
        <div class="sidebar-title">示教程序</div>
        <button v-for="(item, index) in programSlots" :key="item?.id || `slot-${index}`" :class="{ active: item ? item.id === program.id : program.name === `示教${index + 1}` }" :title="item ? item.name : '新建此示教程序'" :disabled="state.busy" @click="selectProgram(item, index)">
          <span>{{ item?.name || `示教${index + 1}` }}</span>
          <small>{{ item ? '已保存' : '空位' }}</small>
        </button>
      </aside>
      <div class="program-editor">
        <label class="program-name">编辑示教程序 · 名称
          <input v-model="program.name" aria-label="程序名称" maxlength="100" placeholder="请输入程序名称" :disabled="state.busy" @input="dirty = true">
          <span>{{ editorMode === 'edit' ? '点位编辑' : '位置采集' }}</span>
        </label>
        <fieldset :disabled="state.busy || editorMode === 'drag'" class="point-fieldset">
          <table class="points-table">
            <thead>
              <tr>
                <th scope="col">序号</th>
                <th v-for="axis in 6" :key="axis" scope="col">J{{ axis }}<small>°</small></th>
                <th scope="col">J7<small>手爪 %</small></th>
                <th scope="col" title="采样时刻，非运动耗时">运行时间<small>采样 ms</small></th>
                <th scope="col">执行</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(point, index) in program.points" :key="index" :class="{ selected: selectedPoint === index }" @click="selectedPoint = index">
                <td><button class="point-index" :aria-label="`选择第 ${index + 1} 点`">{{ index + 1 }}</button></td>
                <td v-for="axis in 6" :key="axis">
                  <input v-model.number="point.joints_deg[axis - 1]" type="number" step="0.1" :min="jointLimits[axis - 1][0]" :max="jointLimits[axis - 1][1]" :aria-label="`第 ${index + 1} 点 J${axis}`" @input="dirty = true">
                </td>
                <td><input :value="handValue(point)" type="number" min="0" max="100" placeholder="不动作" :aria-label="`第 ${index + 1} 点 J7 手爪开度`" @input="setHand(point, $event.target.value)"></td>
                <td><input v-model.number="point.time_ms" type="number" min="0" max="4294967295" step="1" :aria-label="`第 ${index + 1} 点运行时间`" @input="dirty = true"></td>
                <td class="point-actions">
                  <button class="command-button" :disabled="!canRun" @click.stop="runPoint(point)">执行</button>
                  <button class="text-button" :disabled="index === 0 || state.busy" @click.stop="movePoint(index, -1)">上移</button>
                  <button class="text-button" :disabled="index === program.points.length - 1 || state.busy" @click.stop="movePoint(index, 1)">下移</button>
                  <button class="text-button" :disabled="state.busy" @click.stop="copyPoint(index)">复制</button>
                  <button class="text-button" :disabled="state.busy || program.points.length <= 1" @click.stop="removePoint(index)">删除</button>
                </td>
              </tr>
              <tr>
                <td colspan="10" class="add-cell"><button class="add-point" @click="add"><span aria-hidden="true">＋</span> 新增点位</button></td>
              </tr>
            </tbody>
          </table>
        </fieldset>
        <div class="editor-empty">
          <span v-if="editorMode === 'drag'">进入示教后，点击“记录当前位置”采集点位。</span>
          <span v-else>选择左侧程序，编辑关节数值后保存。J7 留空表示手爪不动作。</span>
        </div>
        <div class="point-options" v-if="currentPoint">
          <span>第 {{ selectedPoint + 1 }} 点</span>
          <label>速度<input v-model.number="currentPoint.speed" type="number" min="0.1" max="100" step="0.1" :disabled="state.busy" @input="dirty = true"></label>
          <label>停留（ms）<input v-model.number="currentPoint.dwell_ms" type="number" min="0" max="3600000" step="1" :disabled="state.busy" @input="dirty = true"></label>
          <span class="muted">运行时间记录采样时刻；回放等待由停留时间控制。</span>
        </div>
      </div>
    </div>
    <div class="playback-options">
      <label>循环次数<input v-model.number="options.loops" type="number" min="1" max="999" step="1"></label>
      <label>速度倍率<input v-model.number="options.speed_scale" type="number" min="0.1" max="3" step="0.1"></label>
      <label>起始点<select v-model.number="options.start_index"><option v-for="(point, index) in program.points" :key="index" :value="index">第 {{ index + 1 }} 点</option></select></label>
      <span>任务：{{ state.task ? stateNames[state.task.state] : '等待操作' }}</span>
      <span v-if="state.task">已完成 {{ state.task.progress.completed_points || 0 }} 个点位</span>
    </div>
    <details class="history-panel">
      <summary>程序备注与执行记录</summary>
      <label class="program-note">备注<input v-model="program.note" maxlength="2000" :disabled="state.busy" @input="dirty = true"></label>
      <button class="command-button" :disabled="state.busy" @click="loadHistory">刷新记录</button>
      <p v-if="!history.length" class="muted">暂无已读取的执行记录。</p>
      <div v-for="item in history" :key="item.id" class="history-row">
        <span>{{ new Date(item.created_at).toLocaleString('zh-CN') }}</span>
        <span>{{ stateNames[item.state] }}</span>
        <button class="command-button" :disabled="state.busy" @click="inspectTask(item.id)">查看结果</button>
      </div>
    </details>
  </section>
</template>

<style scoped src="./Teach.css"></style>
