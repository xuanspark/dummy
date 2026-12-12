# 文档归档规则

- 开发任务清单及辅助文档统一放在根目录的 `开发清单/`，包括命名规则、问题定位规范、实机测试记录和开发验收报告；后续不再将这些文档新增到根目录。
- `修改日志.md`、`编译指南.md` 为归档例外，固定放在项目根目录，与 `AGENTS.md` 同级。专项原始测试数据、源码、配置和本地参考资料继续按现有目录管理。
- 移动文档时同步核对相对链接与工具中的文件路径；历史原始记录、哈希清单不因目录调整而重写。

# 前端与HTML预览同步规则

- 当前HTML预览目录为 `test/cs`。用户已要求后续前端开发与界面修改保持此目录同步，不再恢复旧版页面或旧截图。
- 正式前端与HTML版必须保留两份独立文件，不能共用模板或跨目录引用另一版的业务源码。正式前端模板和页级样式位于 `shared/pages`，逻辑与基础样式位于 `shared/workbench`；HTML版对应文件分别位于 `test/cs/pages` 和 `test/cs/source`。
- 两份文件通过 `devtools/html_preview/sync.mjs` 按原始字节双向同步。修改任一侧后检查差异，运行同步，再复审另一侧；同一文件两边都有不同修改或文件缺失时停止同步，人工核对，不覆盖、不自动删除。
- `test/cs/index.html`、`普通版.html`、`ROS版.html` 为离线入口；`assets/workbench.js` 与 `assets/workbench.css` 是生成文件，不手工修改。
- 在任一前端目录运行 `npm.cmd run dev` 时，任一侧源文件变更会自动双向同步并生成离线资源；`npm.cmd run build` 在编译前同步。没有开发服务时执行 `npm.cmd run html:sync`。只构建HTML侧、暂不同步时，停止开发服务后执行 `npm.cmd run html:build`。
- `npm.cmd run html:status` 查看逐文件同步进度；`test/cs/sync-state.json` 保存上次同步基线与方向，`同步记录.json` 保存构建校验值。不要手工改动同步基线。演示接口 `test/cs/runtime` 与正式后端接口各自独立，不双向覆盖。
- 前端或HTML模板修改完成后，运行两版构建和 `npm.cmd run html:check`，确认页面与离线预览一致后提交生成资源及同步记录。
- 离线交互仅用于布局和交互预览，演示接口位于 `test/cs/runtime`，不得接入真实设备、真实业务数据库或真实网络指令。
