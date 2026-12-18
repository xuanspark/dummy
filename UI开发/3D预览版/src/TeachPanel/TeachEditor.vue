<script src="./TeachEditor.js"></script>

<template>
  <div class="teach-layout">
    <section class="teach-toolbar" aria-label="示教方式与操作">
      <div class="teach-actions">
        <button class="quick tone-green" :disabled="!canEnter || bench.state.status.teach_mode === 'EDIT'" @click="enter()">
          <b>TEACH ON</b><span>{{ preparing ? '准备 HOME' : '进入示教' }}</span>
        </button>
        <button class="quick mode-button" :class="{ active: mode === 'drag' }" :disabled="!canEnter" @click="enter()">
          <b>DRAG</b><span>拖动示教</span>
        </button>
        <button class="quick mode-button" :class="{ active: bench.state.status.teach_mode === 'EDIT' }"
                :disabled="!bench.ready.value || phase !== 'idle' || bench.state.status.teach_mode === 'EDIT'" @click="changeMode('EDIT')">
          <b>EDIT</b><span>编辑示教</span>
        </button>
        <button class="quick tone-blue" :disabled="locked" @click="create">
          <b>NEW</b><span>新建程序</span>
        </button>
        <button class="quick tone-gray" :disabled="!bench.ready.value || phase !== 'idle' || bench.state.status.teach_mode === 'OFF'"
                title="退出示教并保持当前位置" @click="changeMode('OFF')">
          <b>TEACH OFF</b><span>退出示教</span>
        </button>
      </div>
      <div class="teach-mode">
        <i class="state-dot"></i>
        <b>{{ bench.state.status.teaching ? '拖动示教中' : bench.state.status.teach_mode === 'EDIT' ? '编辑示教' : '未进入示教' }}</b>
      </div>
    </section>

    <section class="program-workspace">
      <aside class="program-library">
        <header><Icon name="teach" /><b>示教程序</b><span>{{ String(programs.length).padStart(2, '0') }}</span></header>
        <div class="program-list">
          <div v-for="(item, index) in programs" :key="item.id" class="program-item"
               :class="{ selected: item.id === program.id }">
            <button class="pick-program" :title="item.name" :disabled="locked" @click="select(item)">
              <small>{{ String(index + 1).padStart(2, '0') }}</small>
              <b>{{ item.name }}</b>
            </button>
            <DeleteButton :disabled="locked" :aria-label="'删除程序：' + item.name" @click="ask(item)" />
          </div>
          <div v-if="!programs.length" class="empty-library">暂无已保存程序<br />点击 NEW 新建</div>
        </div>
        <div class="library-tools">
          <label>导入<input type="file" :disabled="locked" accept=".json,application/json"
                 aria-label="导入示教程序" @change="importProgram" /></label>
          <button @click="exportProgram">导出</button>
        </div>
      </aside>
      <div class="program-editor">
        <div class="program-heading">
          <label><span>编辑程序名称</span>
            <input v-model="program.name" :disabled="locked" maxlength="100" aria-label="程序名称" @input="dirty = true" />
          </label>
          <small>{{ dirty ? '未保存' : program.id ? '已保存' : '新程序' }}</small>
          <button class="quick tone-blue" :disabled="locked" @click="save"><b>SAVE</b><span>保存程序</span></button>
        </div>
        <div class="capture-options">
          <button v-if="canPreview" class="button reverse-preview" :disabled="!bench.canMove.value"
                  @click="play(false, true)">反向试放至 P0</button>
          <template v-if="mode === 'drag'">
            <button class="button" :disabled="!bench.ready.value || phase !== 'idle'"
                    title="从 HOME 开始，已有点位时另建程序" @click="start">开始录制</button>
            <button class="button" :disabled="!bench.ready.value || phase === 'idle'" @click="toggle">
              {{ phase === 'paused' ? '继续录制' : '暂停录制' }}
            </button>
            <button class="button" :disabled="!bench.ready.value || phase === 'idle'" @click="stopRecording">停止录制</button>
            <label>周期<input v-model.number="period" type="number" min="50" max="2000"
                            aria-label="采样周期" :disabled="phase !== 'idle'" />ms</label>
            <span>{{ phase === 'running' ? '● 录制中' : phase === 'paused' ? '已暂停' : '待录制' }} · {{ (elapsed / 1000).toFixed(1) }} 秒 · {{ count }} 帧</span>
          </template>
          <template v-if="mode === 'edit'">
            <button class="button point-order" :disabled="readOnly || selected <= 0 || !currentPoint"
                    @click="edit('move', selected, selected - 1)">↑ 上移</button>
            <button class="button point-order" :disabled="readOnly || selected >= program.points.length - 1 || !currentPoint"
                    @click="edit('move', selected, selected + 1)">↓ 下移</button>
            <span>J7 灰字为保持，输入 0 为闭合</span>
          </template>
        </div>
        <div ref="sheet" class="point-sheet">
          <table class="point-table" aria-label="示教点位编辑">
            <colgroup>
              <col class="index-col" /><col v-for="n in 7" :key="n" class="axis-col" />
              <col class="dwell-col" /><col class="run-col" />
            </colgroup>
            <thead><tr>
              <th>序号</th><th v-for="n in 6" :key="n">J{{ n }}<small>角度 °</small></th>
              <th>J7<small>开度 %</small></th><th>停留时间<small>秒</small></th><th>操作</th>
            </tr></thead>
            <tbody>
              <tr v-for="(point, index) in program.points" :key="index"
                  :class="{ selected: selected === index }" @click="selectRow(index)"
                  @focusin="$event.target.matches('input') && selectRow(index)"
                  @contextmenu.prevent="showMenu($event, index)" @dragover.prevent
                  @drop.prevent="edit('move', dragging, index); dragging = null">
                <td>
                  <button class="row-index" :draggable="!readOnly" title="拖动排序，右键编辑"
                          :aria-label="'选择点位' + (index + 1)"
                          @dragstart="dragging = index; $event.dataTransfer.setData('text/plain', String(index))"
                          @dragend="dragging = null">{{ String(index + 1).padStart(2, '0') }}</button>
                </td>
                <td v-for="n in 6" :key="n">
                  <input v-model.number="point.joints_deg[n - 1]" type="number" :min="jointLimits[n - 1][0]"
                         :max="jointLimits[n - 1][1]" step="0.1" :aria-label="'第' + (index + 1) + '点 J' + n"
                         :disabled="readOnly" @input="dirty = true" />
                </td>
                <td>
                  <input :value="handValue(point)" type="number" min="0" max="100" step="0.1"
                         :placeholder="openings[index]" :title="handValue(point) === '' ? '保持开度，不发送手爪动作' : '目标开度 ' + handValue(point) + '%'"
                         :aria-label="'第' + (index + 1) + '点手爪开度'" :disabled="readOnly"
                         @input="changeHand(point, $event.target.value)" />
                </td>
                <td>
                  <input :value="point.dwell_ms / 1000" type="number" min="0" max="3600" step="0.1"
                         :aria-label="'第' + (index + 1) + '点停留秒数'" :disabled="readOnly"
                         @input="setDwell(point, $event.target.value)" />
                </td>
                <td>
                  <div class="point-actions">
                    <button class="button point-go" :disabled="!bench.canMove.value"
                            :aria-label="'执行第' + (index + 1) + '点'" title="执行" @click.stop="selected = index; run(point, index)">
                      <span v-if="bench.state.status.point_progress?.number === index + 1">
                        {{ bench.state.status.point_progress.percent }}%
                      </span>
                      <Icon v-else name="play" />
                    </button>
                    <DeleteButton :disabled="readOnly" :aria-label="'删除第' + (index + 1) + '点'"
                                  @click.stop="edit('delete', index)" />
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
          <button v-if="mode === 'edit'" class="add-point" :disabled="readOnly || program.points.length >= 1000"
                  @click="edit('add')"><Icon name="plus" />添加示教点</button>
          <div v-if="!program.points.length" class="editor-empty">
            {{ mode === 'drag' ? '在 HOME 开始录制，再拖动关节或手爪' : '按行编排动作，直接修改对应参数' }}
          </div>
        </div>
        <div class="program-footer">
          <span><b>{{ program.points.length }}</b> 个点位</span>
          <label>循环<input v-model.number="options.loops" type="number" min="1" max="999" aria-label="回放循环次数" />次</label>
          <label v-if="currentPoint">速度<input v-model.number="currentPoint.speed" :disabled="readOnly" type="number"
                 min="0.1" max="100" step="0.1" aria-label="选中点位速度" @input="dirty = true" /></label>
          <label>倍率<input v-model.number="options.speed_scale" type="number" min="0.1" max="3" step="0.1" aria-label="回放速度倍率" />×</label>
          <label>起点<select v-model.number="options.start_index" aria-label="回放起点">
            <option v-for="(_, index) in program.points" :key="index" :value="index">{{ index + 1 }}</option>
          </select></label>
        </div>
      </div>
    </section>

    <Teleport to="body">
      <div v-if="menu" class="split-point-menu" :style="{ left: menu.left, top: menu.top }" @pointerdown.stop>
        <button :disabled="program.points.length >= 1000" @click="edit('copy', menu.index)">复制点位</button>
        <button :disabled="program.points.length >= 1000" @click="edit('before', menu.index)">在前面插入</button>
        <button :disabled="program.points.length >= 1000" @click="edit('after', menu.index)">在后面插入</button>
        <button @click="ask()">清空点位</button>
      </div>
    </Teleport>
    <dialog ref="dialog" class="origin-choice" aria-labelledby="remove-title">
      <h3 id="remove-title">{{ pending ? '删除程序' : '清空点位' }}</h3>
      <p v-if="pending">删除“{{ pending.name }}”及其 {{ pending.points.length }} 个已保存点位？</p>
      <p v-if="pending" class="remove-note">删除后无法恢复。</p>
      <p v-if="pending && pending.id === program.id && dirty">当前未保存的修改也会丢失。</p>
      <p v-if="!pending">清空当前程序的 {{ program.points.length }} 个点位？保存前可按 Ctrl+Z 撤销。</p>
      <footer>
        <button autofocus @click="dialog.close()">取消</button>
        <button class="confirm-remove" @click="confirmRemoval">{{ pending ? '确认删除' : '确认清空' }}</button>
      </footer>
    </dialog>
    <dialog ref="supportDialog" class="origin-choice" aria-labelledby="support-title">
      <h3 id="support-title">模拟已到 HOME，请扶稳机械臂</h3>
      <p>请确认手爪空载并扶稳机械臂。确认后六轴和手爪都将模拟失能，请持续托住机械臂，待进入拖动示教后再拖动。取消将保持使能。</p>
      <footer>
        <button autofocus @click="supportDialog.close()">取消</button>
        <button class="primary" @click="startDrag">已扶稳，开始拖动示教</button>
      </footer>
    </dialog>
    <dialog ref="releaseDialog" class="origin-choice" aria-labelledby="release-title">
      <h3 id="release-title">{{ nextMode === 'EDIT' ? '进入编辑示教' : '退出拖动示教' }}</h3>
      <p>请扶稳机械臂。确认后将同步当前姿态并模拟恢复使能，保持当前位置。</p>
      <footer>
        <button autofocus @click="releaseDialog.close()">取消</button>
        <button class="primary" @click="release">已扶稳，恢复使能</button>
      </footer>
    </dialog>
    <dialog ref="originDialog" class="origin-choice" aria-labelledby="origin-question">
      <h3 id="origin-question">最后一轮结束后是否返回 P0？</h3>
      <p>共 {{ options.loops }} 轮，每轮从 P0 开始，按顺序播放，轮间沿轨迹倒序返回，手爪同步。</p>
      <footer>
        <button autofocus @click="originDialog.close()">取消</button>
        <button @click="play(false)">最后保持末点</button>
        <button class="primary" @click="play(true)">结束返回 P0</button>
      </footer>
    </dialog>
    <section class="playback-bar" aria-label="程序回放">
      <span><i class="state-dot"></i><b>{{ progress }}</b><small>{{ program.points.length }} 个点位 · {{ options.loops }} 轮</small></span>
      <div>
        <button class="quick tone-green" :disabled="!bench.canMove.value || !program.points.length" @click="run()">
          <b>RUN</b><span>正式回放</span>
        </button>
        <button class="quick tone-gray" :disabled="locked || !bench.ready.value || !bench.state.status.enabled"
                title="保存、返回 REST、闭合手爪并失能" @click="finish">
          <b>CLOSE</b><span>结束并休息</span>
        </button>
        <button class="quick tone-orange" :disabled="!bench.controls.value.canPause || bench.controlBusy.value" @click="bench.control('pause')">
          <b>PAUSE</b><span>暂停</span>
        </button>
        <button class="quick tone-teal" :disabled="!bench.controls.value.canResume || bench.controlBusy.value" :title="bench.controls.value.resumeTitle" @click="bench.control('resume')">
          <b>RESUME</b><span>{{ bench.controls.value.resumeLabel }}</span>
        </button>
        <button class="quick tone-red" :disabled="!bench.controls.value.canStop" @click="bench.control('stop')">
          <b>E-STOP</b><span>{{ bench.state.status.simulation ? '停止模拟' : '软件急停' }}</span>
        </button>
      </div>
    </section>
  </div>
</template>

<style scoped src="../../../../test/cs/source/Integrated/Teach/Teach.css"></style>
<style scoped src="../../../../test/cs/pages/Teach/page.css"></style>
