<script src="./MotionControl.js"></script>

<template>
  <section>
    <div class="joint-grid">
      <article v-for="index in 6" :key="index" class="joint-card">
        <span>关节 J{{ index }}</span>
        <strong>{{ state.status.connected ? Number(state.status.joints_deg?.[index - 1] || 0).toFixed(2) : '—' }}<small>°</small></strong>
        <span class="muted">当前位置</span>
      </article>
    </div>
    <div class="motion-grid">
      <article class="card">
        <div class="card-heading"><h3>关节点位运动</h3><button class="secondary" :disabled="!state.status.connected" @click="readCurrent">读取当前位置</button></div>
        <form @submit.prevent="move">
          <div class="target-grid">
            <label v-for="index in 6" :key="index">J{{ index }} 目标角度<input v-model.number="target.joints_deg[index - 1]" type="number" step="0.01" required></label>
          </div>
          <div class="target-grid">
            <label>运动速度<input v-model.number="target.speed" type="number" min="0.1" max="100" step="0.1" required></label>
            <label>手爪动作<select v-model="target.hand_action"><option value="none">不动作</option><option value="open">张开</option><option value="close">闭合</option><option value="percent">指定开度</option></select></label>
            <label>手爪开度（%）<input v-model.number="target.hand_percent" type="number" min="0" max="100" :disabled="target.hand_action !== 'percent'"></label>
          </div>
          <p class="hint">单点运动受编辑限速约束。拖动示教状态下禁止运动，需先退出示教。</p>
          <button type="submit" :disabled="state.busy || !state.status.connected || state.status.teaching || !!state.status.active_task_id">执行单点运动</button>
        </form>
      </article>
      <article class="card">
        <div class="card-heading"><h3>任务状态</h3><span class="badge">顺序执行</span></div>
        <div class="task-state">{{ state.task ? stateNames[state.task.state] : '等待任务' }}</div>
        <p>{{ state.task?.progress?.message || '提交运动后在这里查看结果' }}</p>
        <dl class="status-list" v-if="state.task">
          <div><dt>已完成点位</dt><dd>{{ state.task.progress.completed_points || 0 }}</dd></div>
          <div><dt>当前点位</dt><dd>{{ (state.task.progress.point_index || 0) + 1 }}</dd></div>
        </dl>
        <div class="toolbar">
          <button class="secondary" :disabled="!state.status.active_task_id || state.busy" @click="control('pause')">暂停</button>
          <button :disabled="!state.status.active_task_id || state.busy" @click="control('resume')">继续</button>
          <button class="danger" :disabled="!state.status.active_task_id || state.busy" @click="control('cancel')">取消任务</button>
        </div>
        <p class="hint">暂停在当前动作完成后生效；点位停留期间暂停会冻结剩余等待时间。</p>
      </article>
    </div>
  </section>
</template>

<style scoped src="./MotionControl.css"></style>
