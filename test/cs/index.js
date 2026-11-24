(() => {
  const U = window.UI
  const descriptions = [
    '柔和紫色强调操作重点，轻阴影分隔分组，保持参考图的按钮顺序。',
    '深蓝面板搭配青色控件，降低背景亮度，保留完整的横向控制行。',
    '暖白底色、铜色重点与细线边界，以克制的视觉呈现相同操作布局。',
    '浅蓝层次、圆润按钮与柔和反馈，让原图中的密集控件更易辨认。',
    '灰蓝分组标题、紧凑行高与清晰边框，适合连续参数编辑。',
  ]
  const tags = ['柔和紫白 / 轻阴影', '深蓝青色 / 暗色控件', '暖白铜色 / 细线边界', '浅蓝层次 / 圆润控件', '灰蓝分组 / 紧凑行高']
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
