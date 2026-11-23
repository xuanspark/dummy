<script lang="ts" src="./TeachPointTable.ts"></script>

<template>
  <section class="teach-table-wrap">
    <div class="table-toolbar">
      <span class="table-title">点位列表</span>
      <span class="table-tip">双击数值可直接编辑，红色单元格表示超限</span>
      <el-button size="small" @click="$emit('insert')">下方插入</el-button>
      <el-button size="small" :disabled="selectedSeqs.length === 0" @click="$emit('duplicate')">复制</el-button>
      <el-button size="small" :disabled="selectedSeqs.length !== 1" @click="$emit('move-up')">上移</el-button>
      <el-button size="small" :disabled="selectedSeqs.length !== 1" @click="$emit('move-down')">下移</el-button>
      <el-button size="small" type="danger" plain :disabled="selectedSeqs.length === 0" @click="$emit('delete')">删除</el-button>
    </div>

    <el-table
      v-model:selection="selected"
      :data="points"
      size="small"
      border
      height="360"
      row-key="seq"
      :row-class-name="({ row }: { row: TeachPoint }) => row.seq === activeSeq ? 'active-teach-row' : ''"
    >
      <el-table-column type="selection" width="44" fixed="left" />
      <el-table-column prop="seq" label="序号" width="58" fixed="left" />
      <el-table-column v-for="joint in ['j1', 'j2', 'j3', 'j4', 'j5', 'j6']" :key="joint" :label="joint.toUpperCase()" width="105">
        <template #default="{ row }">
          <el-input-number
            :model-value="row[joint as keyof TeachPoint] as number"
            :controls="false"
            :precision="2"
            size="small"
            :class="{ 'limit-error': pointErrors(row).some((message) => message.startsWith(joint.toUpperCase())) }"
            @change="(value: number | undefined) => update(row, joint as keyof TeachPoint, value ?? 0)"
          />
        </template>
      </el-table-column>
      <el-table-column label="手爪" width="115">
        <template #default="{ row }">
          <el-select :model-value="row.hand_action" size="small" @change="(value: TeachPoint['hand_action']) => update(row, 'hand_action', value)">
            <el-option label="不动作" value="none" />
            <el-option label="张开" value="open" />
            <el-option label="闭合" value="close" />
            <el-option label="开度" value="percent" />
          </el-select>
          <el-input-number v-if="row.hand_action === 'percent'" :model-value="row.hand_percent ?? 50" :min="0" :max="100" size="small" @change="(value: number | undefined) => update(row, 'hand_percent', value ?? 50)" />
          <span v-else class="hand-readout">{{ handLabel(row) }}</span>
        </template>
      </el-table-column>
      <el-table-column label="速度" width="92">
        <template #default="{ row }">
          <el-input-number :model-value="row.speed" :min="1" :max="100" :controls="false" size="small" @change="(value: number | undefined) => update(row, 'speed', value ?? 1)" />
        </template>
      </el-table-column>
      <el-table-column label="停留(ms)" width="105">
        <template #default="{ row }">
          <el-input-number :model-value="row.dwell_ms" :min="0" :max="3600000" :controls="false" size="small" @change="(value: number | undefined) => update(row, 'dwell_ms', value ?? 0)" />
        </template>
      </el-table-column>
      <el-table-column prop="time_ms" label="时间(ms)" width="92" />
      <el-table-column label="类型" width="100">
        <template #default="{ row }">{{ kindLabel(row.kind) }}</template>
      </el-table-column>
      <el-table-column label="备注" min-width="170">
        <template #default="{ row }">
          <el-input :model-value="row.note" size="small" @change="(value: string) => update(row, 'note', value)" />
        </template>
      </el-table-column>
    </el-table>
  </section>
</template>

<style scoped src="./TeachPointTable.css"></style>
