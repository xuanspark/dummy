(() => {
  const U = window.UI
  const descriptions = [
    '保留参考图的纵向分组、六行滑条与左侧程序列表，作为对照方案。',
    '参数整行集中在查询下方，手爪横排前置，示教程序使用顶部横向列表。',
    '参数使用连续横带，六个关节各占一行，独立手爪横条放在关节区下方。',
    '维护整行前置，手爪完整横条放在上方，示教程序右置、工具整行下置。',
    '参数设置优先展示，运动操作整体下置，示教程序索引放在编辑区下方。',
  ]
  const tags = ['参考图布局 / 对照版', '完整横排 / 顶部程序栏', '连续参数带 / 底部手爪条', '手爪前置 / 右侧程序栏', '下置操作 / 底部程序栏']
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
      const iframe = frame.querySelector('iframe')
      const isTeach = iframe.getAttribute('src').startsWith('Teach/')
      const width = isTeach ? 941 : 883
      const height = isTeach ? 535 : 831
      const scale = frame.clientWidth / width
      iframe.style.width = width + 'px'
      iframe.style.height = height + 'px'
      iframe.style.transform = `scale(${scale})`
      frame.style.height = `${height * scale}px`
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
      resize()
    })
  })
})()
