# 前端与HTML预览同步规则

- 当前HTML预览目录为 `test/cs`。用户已要求后续前端开发与界面修改保持此目录同步，不再恢复旧版页面或旧截图。
- 两版前端与HTML预览共用 `test/cs/pages/*/page.html`。修改页面结构时直接修改这些模板；它们包含Vue模板指令，不能作为独立页面双击打开。
- 页面样式优先在对应的 `test/cs/pages/*/page.css` 调整，现有基础样式与交互逻辑位于 `shared/workbench`。两者共同用于正式前端和离线预览。
- `test/cs/index.html`、`普通版.html`、`ROS版.html` 为离线入口；`assets/workbench.js` 与 `assets/workbench.css` 是生成文件，不手工修改。
- 在任一前端目录运行 `npm.cmd run dev` 时，源文件变更会自动同步离线资源；`npm.cmd run build` 也会同步。没有开发服务时执行 `npm.cmd run html:sync`。
- 前端或HTML模板修改完成后，运行两版构建和 `npm.cmd run html:check`，确认页面与离线预览一致后提交生成资源及同步记录。
- 离线交互仅用于布局和交互预览，演示接口位于 `test/cs/runtime`，不得接入真实设备、真实业务数据库或真实网络指令。
