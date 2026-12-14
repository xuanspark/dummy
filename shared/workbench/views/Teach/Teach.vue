<script src="./Teach.js"></script>

<template>
  <div class="teach-layout">
    <aside class="card program-library">
      <header class="card-header"><h2>程序库<span class="program-count">{{ programs.length }}</span></h2><button class="icon-button" aria-label="新建程序" :disabled="bench.state.busy" @click="create"><Icon name="plus" /></button></header>
      <div class="program-list">
        <div v-for="(item, index) in programs" :key="item.id" class="program-row">
          <button class="program-item" :class="{ active: program.id === item.id }" :disabled="bench.state.busy" @click="select(item)"><span class="program-number">{{ String(index + 1).padStart(2, '0') }}</span><span><b>{{ item.name }}</b><small>版本 {{ item.revision }} · {{ item.point_count }} 个点位</small></span><Icon name="chevron" /></button>
          <button class="program-delete" :disabled="bench.state.busy" :aria-label="`删除${item.name}`" @click.stop="removeProgram(item)">×</button>
        </div>
        <div v-if="!programs.length" class="library-empty"><Icon name="teach" /><span>从第一个程序开始</span><small>创建程序，记录运动路径</small><button class="button" @click="create">新建程序</button></div>
      </div>
      <div class="library-footer"><label class="button import-button"><Icon name="plus" />导入<input type="file" accept=".json,application/json" aria-label="导入示教程序" @change="importProgram" /></label><button class="button" @click="exportProgram">导出</button></div>
    </aside>
    <section class="card teach-editor">
      <header class="editor-header"><div class="program-title"><Icon name="teach" /><input v-model="program.name" aria-label="程序名称" maxlength="100" @input="dirty = true" /><span class="save-indicator" :class="{ dirty }">{{ dirty ? '未保存' : program.id ? '已保存' : '新程序' }}</span></div><div class="editor-modes"><button :class="{ active: mode === 'edit' }" @click="mode = 'edit'">数值编辑</button><button :class="{ active: mode === 'drag' }" @click="mode = 'drag'">实体示教</button></div></header>
      <div class="teach-actions">
        <label v-if="mode === 'drag'">
          <input v-model="includeHand" type="checkbox" :disabled="bench.state.busy" aria-label="同时采集手爪开度" />
          同时采集手爪开度（默认采集，回放时开度未变不动作）
        </label>
        <template v-if="mode === 'drag'"><button class="button warning" :disabled="!bench.ready.value || bench.state.status.teaching" @click="enter"><Icon name="motion" />进入示教</button><button class="button primary" :disabled="!bench.ready.value || !bench.state.status.teaching" @click="record"><Icon name="point" />记录当前位置</button></template>
        <button v-else class="button" :disabled="bench.state.busy" @click="add"><Icon name="plus" />新增点位</button>
        <span class="point-total">{{ program.points.length }} 个点位<span>· 六轴 + 手爪</span></span><button class="button" :disabled="bench.state.busy" @click="save"><Icon name="save" />保存程序</button><button class="button" :disabled="!bench.ready.value" @click="finish">结束并休息</button>
      </div>
      <div class="point-table-scroll">
        <table class="point-table"><thead><tr><th>点位</th><th v-for="n in 6" :key="n">J{{ n }} <small>°</small></th><th>手爪 <small>%</small></th><th>停留 <small>ms</small></th><th></th></tr></thead>
          <tbody><tr v-for="(point, index) in program.points" :key="index" :class="{ selected: selected === index }" @click="selected = index"><td><span class="point-number"><i></i>{{ String(index + 1).padStart(2, '0') }}</span></td><td v-for="n in 6" :key="n"><input v-model.number="point.joints_deg[n - 1]" type="number" step="0.1" :min="jointLimits[n - 1][0]" :max="jointLimits[n - 1][1]" :disabled="mode === 'drag' || bench.state.busy" :aria-label="`第${index + 1}点 J${n}`" @input="dirty = true" /></td><td><input :value="handValue(point)" type="number" min="0" max="100" step="0.1" placeholder="—" :disabled="mode === 'drag' || bench.state.busy" :aria-label="`第${index + 1}点手爪开度`" @input="changeHand(point, $event.target.value)" /></td><td><input v-model.number="point.dwell_ms" type="number" min="0" max="3600000" step="1" :disabled="bench.state.busy" :aria-label="`第${index + 1}点停留时间`" @input="dirty = true" /></td><td class="point-actions"><button class="point-play" :disabled="!bench.canMove.value" :aria-label="`执行第${index + 1}点`" @click.stop="run(point)"><Icon name="play" /></button><button class="point-action" :disabled="mode !== 'edit' || bench.state.busy || index === 0" :aria-label="`上移第${index + 1}点`" @click.stop="movePoint(index, -1)">↑</button><button class="point-action" :disabled="mode !== 'edit' || bench.state.busy || index === program.points.length - 1" :aria-label="`下移第${index + 1}点`" @click.stop="movePoint(index, 1)">↓</button><button class="point-delete" :disabled="mode !== 'edit' || bench.state.busy" :aria-label="`删除第${index + 1}点`" @click.stop="removePoint(index)">×</button></td></tr></tbody>
        </table>
        <div v-if="!program.points.length" class="points-empty"><span class="empty-cross"><Icon name="point" /></span><b>让动作成为程序</b><span>{{ mode === 'drag' ? '进入实体示教，停稳后记录当前位置' : '添加第一个点位，或切换实体示教采集姿态' }}</span><button v-if="mode === 'edit'" class="button" @click="add"><Icon name="plus" />添加第一个点位</button></div>
      </div>
      <div class="point-properties"><template v-if="currentPoint"><span>点位 {{ String(selected + 1).padStart(2, '0') }}</span><label>速度<input v-model.number="currentPoint.speed" type="number" min="0.1" max="100" step="0.1" aria-label="选中点位速度" @input="dirty = true" /></label><span class="property-divider"></span></template><label class="program-note">备注<input v-model="program.note" placeholder="为这个程序添加备注…" maxlength="2000" aria-label="程序备注" @input="dirty = true" /></label></div>
      <footer class="playback-bar"><label>循环<input v-model.number="options.loops" type="number" min="1" max="999" aria-label="回放循环次数" />次</label><label>倍率<input v-model.number="options.speed_scale" type="number" min="0.1" max="3" step="0.1" aria-label="回放速度倍率" />×</label><label>起点<select v-model.number="options.start_index" aria-label="回放起点"><option v-for="(_, index) in program.points" :key="index" :value="index">{{ String(index + 1).padStart(2, '0') }}</option></select></label><span class="playback-state">{{ progress }}</span><button class="button primary" :disabled="!bench.canMove.value || !program.points.length" @click="run()"><Icon name="play" />回放程序</button></footer>
    </section>
  </div>
</template>

<style scoped src="./Teach.css"></style>
