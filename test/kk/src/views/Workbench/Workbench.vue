<script src="./Workbench.js"></script>

<template>
  <div class="prototype-stage">
    <main
      class="workbench-shell"
      :class="{ 'workbench-shell--teaching': activePage === 'teaching' }"
      aria-label="上位机测试页面"
    >
      <section class="test-block test-block-one" aria-label="品牌、导航与节点状态">
        <div class="test-brand">
          <span class="test-brand-mark" aria-hidden="true">T3</span>
          <span class="test-brand-wordmark">T3 STUDIO</span>
          <span class="test-brand-divider" aria-hidden="true"></span>
          <span class="test-project-name">机械臂工作台</span>
        </div>

        <nav class="test-navigation" aria-label="工作模块">
          <button
            type="button"
            class="test-navigation-item"
            :class="{ 'is-active': activePage === 'motion' }"
            :aria-current="activePage === 'motion' ? 'page' : null"
            @click="setActivePage('motion')"
          >
            运动控制
          </button>
          <button
            type="button"
            class="test-navigation-item"
            :class="{ 'is-active': activePage === 'teaching' }"
            :aria-current="activePage === 'teaching' ? 'page' : null"
            @click="setActivePage('teaching')"
          >
            示教控制
          </button>
        </nav>

        <div class="test-node-status" role="group" aria-label="节点状态，J1 至 J7 未采集">
          <span class="test-node-label">节点状态</span>
          <span class="test-node-collection">未采集</span>
          <ul class="test-node-list">
            <li
              v-for="node in 7"
              :key="node"
              class="test-node-item"
              :aria-label="`J${node} 未采集`"
            >
              <span class="test-node-indicator" aria-hidden="true"></span>
              <span>J{{ node }}</span>
            </li>
          </ul>
        </div>

        <div class="test-window-actions" aria-label="窗口操作">
          <button type="button" class="test-window-action" aria-label="最小化">−</button>
          <button type="button" class="test-window-action" aria-label="关闭">×</button>
        </div>
      </section>
      <section class="test-block test-block-two" aria-label="第二块，750像素宽，50像素高">
        <ConnectionToolbar
          @connection-change="isConnected = $event"
          @feedback="handleFeedback"
        />
      </section>
      <template v-if="activePage === 'motion'">
        <section
          class="test-block test-block-three"
          aria-label="第三块，750像素宽，180像素高，运动控制位置预览"
        >
          <MotionCommandLayout
            :connected="isConnected"
            @feedback="handleFeedback"
          />
        </section>
        <section
          class="test-block test-block-four"
          aria-label="第四块，750像素宽，190像素高，关节滑动控制"
        >
          <JointSliderPanel @feedback="handleFeedback" />
        </section>
      </template>
      <KeepAlive>
        <Teaching v-if="activePage === 'teaching'" />
      </KeepAlive>
      <section class="test-block test-block-five" aria-label="第五块本地终端，750像素宽，250像素高">
        <TerminalPanel
          :logs="feedbackLogs"
          @clear="clearFeedback"
          @command="handleTerminalCommand"
        />
      </section>
    </main>
  </div>
</template>

<style src="./Workbench.css"></style>
