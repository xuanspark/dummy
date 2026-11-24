/* 整合页使用已确认的三种视图，共享一次页面会话。 */
(() => {
  const layouts = {
    BasicSettings: 4,
    MotionControl: 4,
    Teach: 3,
  }
  const requested = location.hash.slice(1)
  const page = Object.hasOwn(layouts, requested) ? requested : 'BasicSettings'
  document.body.dataset.page = page
  document.body.dataset.variant = layouts[page]
  window.IntegratedPreview = { layouts }
  window.PreviewPage = window.PreviewPages[page]
})()
