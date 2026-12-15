<script src="./App.js"></script>

<template>
  <div class="workbench">
    <aside class="sidebar">
      <div class="brand-mark">臂</div>
      <h1>机械臂工作台</h1>
      <p class="edition">{{ edition }}</p>
      <nav aria-label="主要页面">
        <button v-for="page in pages" :key="page.key" :class="{ selected: state.page === page.key }" @click="state.page = page.key">
          <span>{{ page.number }}</span>{{ page.name }}
        </button>
      </nav>
      <div class="sidebar-note">六轴运动 · 手爪控制<br>示教存储 · 任务调度</div>
    </aside>
    <div class="workspace">
      <header class="topbar">
        <div>
          <span class="eyebrow">设备工作空间</span>
          <h2>{{ pages.find(page => page.key === state.page).name }}</h2>
        </div>
        <div class="connection">
          <span class="status-dot" :class="{ online: state.status.connected }"></span>
          {{ state.status.connected ? '设备已连接' : '设备未连接' }}
          <span v-if="state.status.simulation" class="badge">模拟设备</span>
          <button class="danger" :disabled="!state.status.active_task_id || state.busy" @click="control('stop')">停止任务</button>
        </div>
      </header>
      <ControlToolbar
        :status="state.status"
        :endpoint="connection.endpoint"
        :baud-rate="connection.baudRate"
        @update:endpoint="connection.endpoint = $event"
        @update:baud-rate="connection.baudRate = $event"
        @command="executeCommand"
      />
      <main>
        <RobotPreview :status="state.status" />
        <div v-if="state.error" class="alert error" role="alert">{{ state.error }}</div>
        <div v-if="state.notice" class="alert notice" role="status">{{ state.notice }}</div>
        <div v-if="state.status.simulation" class="simulation-note">当前连接软件模拟设备，运动结果不代表真实机械臂性能。</div>
        <div v-if="state.health.runtime === 'local_simulation'" class="simulation-note">页面验收夹具：本会话未启动 ROS 2 节点，不能作为 ROS 2 联调结果。</div>
        <KeepAlive>
          <BasicSettings v-if="state.page === 'settings'" />
          <MotionControl v-else-if="state.page === 'motion'" />
          <Teach v-else />
        </KeepAlive>
      </main>
      <footer>
        <span>版本 {{ state.health.version || '0.3.2' }}</span>
        <span>{{ state.task ? stateNames[state.task.state] || '状态待核对' : '当前没有任务' }}</span>
        <span>程序与执行记录保存在本机</span>
      </footer>
    </div>
  </div>
</template>
