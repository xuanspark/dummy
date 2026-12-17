<script src="./TerminalPanel.js"></script>

<template>
  <section class="terminal-panel" aria-label="本地终端">
    <header class="terminal-panel-header">
      <div class="terminal-panel-title">
        <span class="terminal-panel-dot" aria-hidden="true"></span>
        <span>本地终端</span>
      </div>
      <div class="terminal-panel-actions">
        <span class="terminal-panel-status">LOCAL PREVIEW</span>
        <button
          type="button"
          class="terminal-panel-clear"
          :disabled="logs.length === 0"
          @click="$emit('clear')"
        >
          <span>Clear</span>
          <span>清空终端</span>
        </button>
        <span class="terminal-panel-close-slot" aria-hidden="true">×</span>
      </div>
    </header>

    <div ref="output" class="terminal-panel-output" role="log" aria-live="polite">
      <p v-if="logs.length === 0" class="terminal-panel-empty">
        <span class="terminal-panel-empty-prompt">~</span>
        等待本地预览命令...
      </p>

      <template v-for="entry in displayLogs" :key="entry.id">
        <div v-if="entry.command" class="terminal-entry terminal-entry--sent">
          <time class="terminal-entry-time">[{{ entry.time }}]</time>
          <span class="terminal-entry-prefix">&gt;&gt;&gt;</span>
          <code class="terminal-entry-command">{{ entry.command }}</code>
        </div>
        <div
          class="terminal-entry terminal-entry--received"
          :class="`terminal-entry--${toneClass(entry.tone)}`"
        >
          <time class="terminal-entry-time">[{{ entry.time }}]</time>
          <span class="terminal-entry-prefix">&lt;&lt;&lt;</span>
          <span class="terminal-entry-message">{{ entry.message || '无响应说明' }}</span>
        </div>
      </template>
    </div>

    <form class="terminal-panel-input" @submit.prevent="submitCommand">
      <span class="terminal-panel-prompt" aria-hidden="true">&gt;&gt;&gt;</span>
      <input
        ref="commandInput"
        v-model="command"
        type="text"
        id="terminal-command"
        name="terminal-command"
        autocomplete="off"
        placeholder="输入本地预览命令"
        aria-label="输入本地预览命令"
        @keydown.up.prevent="moveHistory(-1)"
        @keydown.down.prevent="moveHistory(1)"
        @keydown.tab.prevent="completeCommand"
      />
      <button type="submit" :disabled="!command.trim()">
        <span>Send</span>
        <span>发送</span>
      </button>
    </form>
  </section>
</template>

<style src="./TerminalPanel.css"></style>
