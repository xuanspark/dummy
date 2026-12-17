<script src="./Teaching.js"></script>

<template>
  <section class="teaching-page" aria-label="示教控制布局区域">
    <div class="teaching-layout">
      <aside class="teaching-panel teaching-sidebar" aria-label="左侧区域，150乘420像素">
        <span>150 × 420</span>
      </aside>

      <div class="teaching-column" aria-label="右侧示教区域">
        <section class="teaching-panel teaching-panel-short" aria-label="右上区域，380乘40像素">
          <span>380*40</span>
        </section>

        <section class="teaching-panel teaching-panel-short" aria-label="右侧第二区域，380乘40像素">
          <span>380*40</span>
        </section>

        <section class="teaching-panel teaching-panel-main" aria-label="右侧主区域，380乘310像素">
          <span>380 × 310</span>
          <div class="teaching-panel-actions" aria-label="布局图标">
            <span class="teaching-panel-icon" role="img" aria-label="编辑图标">
              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path d="M12 20h9"></path>
                <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z"></path>
              </svg>
            </span>
            <span class="teaching-panel-icon" role="img" aria-label="关闭图标">
              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path d="m18 6-12 12"></path>
                <path d="m6 6 12 12"></path>
              </svg>
            </span>
          </div>
        </section>

        <section class="teaching-panel teaching-panel-footer" aria-label="右下区域，380乘30像素">
          <span>380*30</span>
        </section>
      </div>
    </div>
  </section>
</template>
