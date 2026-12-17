<script src="./Workbench.js"></script>

<template>
  <div class="prototype-stage">
    <main class="workbench-shell" aria-label="上位机测试页面">
      <section class="test-block test-block-one" aria-label="品牌、导航与节点状态">
        <div class="test-brand">
          <span class="test-brand-mark" aria-hidden="true">T3</span>
          <span class="test-brand-wordmark">T3 STUDIO</span>
          <span class="test-brand-divider" aria-hidden="true"></span>
          <span class="test-project-name">机械臂工作台</span>
        </div>

        <nav class="test-navigation" aria-label="工作模块">
          <span class="test-navigation-item is-active">运动控制</span>
          <span class="test-navigation-item">示教控制</span>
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
      </section>
      <section class="test-block test-block-two">第二块 · 1000px × 50px</section>
      <section class="test-block test-block-three">第三块 · 1000px × 260px</section>
      <section class="test-block test-block-four">第四块 · 1000px × 260px</section>
      <section class="test-block test-block-five">第五块 · 1000px × 200px</section>
    </main>
  </div>
</template>

<style src="./Workbench.css"></style>
