<script src="./PreviewFeedback.js"></script>

<template>
  <section class="preview-feedback" aria-label="操作反馈与记录">
    <header class="preview-feedback-header">
      <h2 class="preview-feedback-title">操作反馈</h2>
      <span class="preview-feedback-badge">本地预览</span>
      <button
        type="button"
        class="preview-feedback-clear"
        :disabled="logs.length === 0"
        @click="$emit('clear')"
      >
        <span class="preview-feedback-clear-code">CLEAR</span>
        <span>清空显示</span>
      </button>
    </header>

    <div
      class="preview-feedback-current"
      :class="`preview-feedback-current--${toneClass(feedback?.tone)}`"
      :role="feedback?.tone === 'error' ? 'alert' : 'status'"
    >
      <span class="preview-feedback-current-label">当前状态</span>
      <span class="preview-feedback-current-message" :title="feedback?.message || ''">
        {{ feedback?.message || '等待操作；当前仅显示本地预览反馈。' }}
      </span>
      <code v-if="feedback?.command" class="preview-feedback-current-command" :title="feedback.command">
        {{ feedback.command }}
      </code>
    </div>

    <div class="preview-feedback-log-heading">
      <h3 class="preview-feedback-log-title">操作记录</h3>
      <span class="preview-feedback-log-count">{{ logs.length }} 条</span>
    </div>

    <ol v-if="logs.length" class="preview-feedback-log-list" aria-label="操作日志">
      <li
        v-for="entry in displayLogs"
        :key="entry.id"
        class="preview-feedback-log-entry"
        :class="`preview-feedback-log-entry--${toneClass(entry.tone)}`"
      >
        <time class="preview-feedback-log-time">{{ entry.time || '—' }}</time>
        <code class="preview-feedback-log-command" :title="entry.command || ''">
          {{ entry.command || '—' }}
        </code>
        <span class="preview-feedback-log-message" :title="entry.message || ''">
          {{ entry.message || '无结果说明' }}
        </span>
      </li>
    </ol>
    <p v-else class="preview-feedback-empty">暂时没有操作记录，点击第三块中的预览按钮后会显示在这里。</p>
  </section>
</template>

<style src="./PreviewFeedback.css"></style>
