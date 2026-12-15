<script src="./App.js"></script>

<template>
  <div class="app-viewport">
    <div class="page-switcher" role="tablist" aria-label="页面切换">
      <button
        v-for="page in pages"
        :key="page.key"
        class="page-tab"
        :class="{ active: state.page === page.key }"
        type="button"
        :disabled="state.busy"
        role="tab"
        :aria-selected="state.page === page.key"
        @click="state.page = page.key"
      >
        {{ page.name }}
      </button>
    </div>

    <div class="screen-panel">
      <header class="page-title">
        <h1>{{ currentPage.name }}</h1>
        <span class="edition-label">{{ edition }} · v1.1.0 · {{ state.status.simulation ? '本地模拟' : '等待连接' }}</span>
      </header>

      <ControlToolbar
        :status="state.status"
        :endpoint="connection.endpoint"
        :baud-rate="connection.baudRate"
        @update:endpoint="connection.endpoint = $event"
        @update:baud-rate="connection.baudRate = $event"
        @command="executeCommand"
      />

      <div v-if="state.error" class="page-alert error" role="alert">{{ state.error }}</div>
      <div v-if="state.notice" class="page-alert notice" role="status">{{ state.notice }}</div>

      <main class="page-content">
        <RobotPreview :status="state.status" />
        <KeepAlive>
          <component :is="currentPage.component" :execute-command="executeCommand" />
        </KeepAlive>
      </main>

      <footer class="terminal-panel">
        <div class="terminal-title">
          <span>终端 · 信息显示</span>
          <button type="button" @click="state.logs = []">清空显示</button>
        </div>
        <div ref="terminalOutput" class="terminal-output" role="log" aria-live="polite">
          <div v-for="(line, index) in state.logs" :key="index" :class="line.type">{{ line.time }}　{{ line.message }}</div>
        </div>
        <form class="terminal-input" @submit.prevent="submitTerminal">
          <span aria-hidden="true">&gt;&gt;&gt;</span>
          <input v-model="terminalCommand" aria-label="终端命令" placeholder="输入命令，例如 #STATUS；固件专属命令仅预览" @keydown.up.prevent="recall(-1)" @keydown.down.prevent="recall(1)">
          <button type="submit" :disabled="!terminalCommand.trim() || state.busy">发送命令</button>
        </form>
      </footer>
    </div>
  </div>
</template>
