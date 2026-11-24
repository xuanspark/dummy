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
        <span class="edition-label">{{ edition }}</span>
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
        <BasicSettings v-if="state.page === 'settings'" :execute-command="executeCommand" />
        <MotionControl v-else-if="state.page === 'motion'" :execute-command="executeCommand" />
        <Teach v-else :execute-command="executeCommand" />
      </main>

      <footer class="terminal-panel">
        <div class="terminal-title">终端，信息显示</div>
        <div class="terminal-output" aria-live="polite">
          <div v-for="(line, index) in terminalLines" :key="`${index}-${line}`">{{ line }}</div>
        </div>
      </footer>
    </div>
  </div>
</template>
