<script src="./Teach.js"></script>

<template>
  <section>
    <article class="card">
      <div class="card-heading"><h3>示教程序</h3><span class="badge">{{ dirty ? '有未保存修改' : '本机存储' }}</span></div>
      <div class="toolbar">
        <select v-model="selectedId" aria-label="已保存程序"><option value="">选择已保存程序</option><option v-for="item in programs" :key="item.id" :value="String(item.id)">{{ item.name }}</option></select>
        <button class="secondary" :disabled="!selectedId || state.busy" @click="load">读取程序</button>
        <button class="secondary" @click="newProgram">新建程序</button>
        <button :disabled="state.busy" @click="save">保存程序</button>
      </div>
      <div class="program-fields">
        <label>程序名称<input v-model="program.name" maxlength="100" placeholder="例如：塑料件抓取流程" @input="dirty = true"></label>
        <label>程序备注<input v-model="program.note" maxlength="2000" placeholder="记录程序用途和操作条件" @input="dirty = true"></label>
      </div>
      <div class="teach-controls">
        <div><strong>{{ state.status.teaching ? '拖动示教模式' : '点位编辑模式' }}</strong><p class="hint">进入使用 !TEACH_ON，退出使用 !TEACH_OFF。退出后设备重新使能。</p></div>
        <div class="toolbar">
          <button class="secondary" :disabled="state.busy || !state.status.connected || !!state.status.active_task_id" @click="teach(!state.status.teaching)">{{ state.status.teaching ? '退出示教' : '进入示教' }}</button>
          <button :disabled="state.busy || !state.status.teaching || !state.status.connected" @click="record">记录当前位置</button>
          <button class="secondary" @click="add">添加编辑点</button>
        </div>
      </div>
      <div class="table-scroll">
        <table class="points-table">
          <thead><tr><th>序号</th><th v-for="index in 6" :key="index">J{{ index }}（°）</th><th>手爪动作</th><th>开度 %</th><th>速度</th><th>停留 ms</th><th>操作</th></tr></thead>
          <tbody>
            <tr v-for="(point, index) in program.points" :key="index">
              <td>{{ index + 1 }}</td>
              <td v-for="axis in 6" :key="axis"><input v-model.number="point.joints_deg[axis - 1]" type="number" step="0.01" :aria-label="`第${index + 1}点J${axis}`" @input="dirty = true"></td>
              <td><select v-model="point.hand_action" @change="dirty = true"><option value="none">不动作</option><option value="open">张开</option><option value="close">闭合</option><option value="percent">指定开度</option></select></td>
              <td><input v-model.number="point.hand_percent" type="number" min="0" max="100" :disabled="point.hand_action !== 'percent'" aria-label="手爪开度" @input="dirty = true"></td>
              <td><input v-model.number="point.speed" type="number" min="0.1" max="100" step="0.1" aria-label="点位速度" @input="dirty = true"></td>
              <td><input v-model.number="point.dwell_ms" type="number" min="0" max="3600000" aria-label="停留时间" @input="dirty = true"></td>
              <td class="point-actions">
                <button class="text-button" :disabled="index === 0" @click="move(index, -1)">上移</button>
                <button class="text-button" :disabled="index === program.points.length - 1" @click="move(index, 1)">下移</button>
                <button class="text-button" @click="copy(index)">复制</button>
                <button class="text-button" :disabled="state.busy" @click="executePoint(point)">执行</button>
                <button class="text-button" :disabled="program.points.length <= 1" @click="remove(index)">删除</button>
              </td>
            </tr>
            <tr v-if="!program.points.length"><td colspan="12" class="empty">尚无点位。可以添加编辑点，或进入示教后记录当前位置。</td></tr>
          </tbody>
        </table>
      </div>
    </article>
    <article class="card playback-card">
      <div class="card-heading"><h3>程序回放</h3><span>{{ state.task ? stateNames[state.task.state] : '尚未执行' }}</span></div>
      <div class="playback-options">
        <label>循环次数<input v-model.number="options.loops" type="number" min="1" max="999"></label>
        <label>速度倍率<input v-model.number="options.speed_scale" type="number" min="0.1" max="3" step="0.1"></label>
        <label>起始点<select v-model.number="options.start_index"><option v-for="(point, index) in program.points" :key="index" :value="index">第 {{ index + 1 }} 点</option></select></label>
        <button :disabled="state.busy || !program.points.length || !state.status.connected || state.status.teaching || !!state.status.active_task_id" @click="run">保存并运行</button>
        <button class="secondary" :disabled="state.busy || !state.status.active_task_id" @click="control('pause')">暂停</button>
        <button class="secondary" :disabled="state.busy || !state.status.active_task_id" @click="control('resume')">继续</button>
      </div>
      <p class="hint">每轮执行从起始点到末尾的片段。任务使用提交时的点位快照，后续编辑不会改变正在运行的程序。</p>
      <p v-if="state.task">已完成 {{ state.task.progress.completed_points || 0 }} 个点位 · {{ state.task.progress.message }}</p>
      <div class="card-heading"><h3>执行记录</h3><button class="secondary" @click="loadHistory">刷新记录</button></div>
      <div v-if="!history.length" class="muted">点击刷新读取最近的执行记录。</div>
      <div v-for="item in history" :key="item.id" class="history-row">
        <span>{{ new Date(item.created_at).toLocaleString() }}</span><span>{{ stateNames[item.state] }}</span><button class="text-button" @click="inspectTask(item.id)">查看结果</button>
      </div>
    </article>
  </section>
</template>

<style scoped src="./Teach.css"></style>
