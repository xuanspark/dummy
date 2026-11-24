(() => {
  const U = window.UI
  const descriptions = [
    '浅色侧栏与轻盈卡片，给每一次操作留出恰好的空间。',
    '中央设备舞台与青色仪表，让关键状态始终保持清晰。',
    '暖白底色、细线与纵向流程，回归安静的仪器工作台。',
    '悬浮导航、大幅场景与玻璃卡片，轻盈地组织复杂控制。',
    '深色侧栏与多栏编辑区，为连续调试与细致编排而设计。',
  ]
  const tags = ['侧栏工作台 / 卡片操作', '暗色驾驶舱 / 横向仪表', '顶部导航 / 纵向流程', '悬浮工作台 / 空间预览', '多栏编辑器 / 紧凑控制']
  const pages = [
    ['BasicSettings', '基础信息配置', 'sliders'],
    ['MotionControl', '运动控制', 'arm'],
    ['Teach', '示教控制', 'layers'],
  ]
  document.querySelector('#design-gallery').innerHTML = U.styles.map((style, index) => `
    <article class="design-card theme-${index + 1}" style="--theme:${style.color}">
      <div class="card-top"><span>方案 0${index + 1}</span><span>${tags[index]}</span></div>
      <a class="preview-link" href="MotionControl/v${index + 1}.html" aria-label="打开${style.name}运动控制预览">
        <div class="preview-frame"><iframe src="MotionControl/v${index + 1}.html?thumbnail" title="${style.name}方案缩略图" loading="lazy" tabindex="-1"></iframe></div>
        <span class="preview-open">打开交互预览 ${U.icon('arrow')}</span>
      </a>
      <div class="card-info"><div><span class="card-english">${style.english}</span><h3>${style.name}<span>0${index + 1}</span></h3></div><div class="color-palette"><i></i><i></i><i></i></div></div>
      <p class="card-description">${descriptions[index]}</p>
      <nav class="page-links" aria-label="${style.name}页面选择">${pages.map(([page, name, icon]) => `<a href="${page}/v${index + 1}.html">${U.icon(icon)}${name}${U.icon('arrow')}</a>`).join('')}</nav>
    </article>
  `).join('')
  const resize = () => {
    document.querySelectorAll('.preview-frame').forEach((frame) => {
      const scale = frame.clientWidth / 1440
      frame.querySelector('iframe').style.transform = `scale(${scale})`
      frame.style.height = `${1040 * scale}px`
    })
  }
  new ResizeObserver(resize).observe(document.querySelector('#design-gallery'))
  resize()
  document.querySelectorAll('.preview-tabs button').forEach((button) => {
    button.addEventListener('click', () => {
      document.querySelectorAll('.preview-tabs button').forEach((item) => {
        item.classList.toggle('active', item === button)
        item.setAttribute('aria-pressed', String(item === button))
      })
      document.querySelectorAll('.design-card').forEach((card, index) => {
        const path = `${button.dataset.page}/v${index + 1}.html`
        card.querySelector('iframe').src = path + '?thumbnail'
        card.querySelector('.preview-link').href = path
        card.querySelector('.preview-link').setAttribute('aria-label', `打开${U.styles[index].name}${button.textContent}预览`)
      })
    })
  })
})()
