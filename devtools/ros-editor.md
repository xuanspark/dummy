# ROS 编辑器环境

Windows 上的项目使用 Python 3.11 检查普通工具；ROS 后端按 Linux Python 3.10 解析。`.vscode/settings.json` 默认解释器为本机的 `E:/Python/311/python.exe`。如果编辑器已有手动选择的解释器，需要切换到该解释器并重新加载语言服务器。

`.ros-editor/humble-20261208/site-packages` 是从本次真实 ROS Humble 安装和工作区生成接口导出的 Python 源码资料。它只加入 Pyright 的搜索路径，不加入运行时 `PYTHONPATH`。其中没有伪造的消息类或空壳类型声明；每个文件的来源和 SHA256 保存在同目录上一级的 `manifest.json`。

缓存不随 Git 提交。换电脑或 ROS 接口变更后，需要重新生成：

```bash
source /opt/ros/humble/setup.bash
source 上位机开发/python/ros版/backend/ros2_ws/install/setup.bash
python3 devtools/ros_editor_env.py export \
  --install-root 上位机开发/python/ros版/backend/ros2_ws/install \
  --output ros-editor.tar.gz
```

先构建最新工作区，再运行导出命令。通过已有 SSH 通道下载该归档，在 Windows 项目根目录执行：

```powershell
E:/Python/311/python.exe -X utf8 devtools/ros_editor_env.py import ros-editor.tar.gz .ros-editor/humble-20261208
```

导入器会先校验路径和所有文件的哈希，拒绝覆盖已有目录。刷新时使用新的快照目录，并同步修改 `pyrightconfig.json` 的两处缓存路径；不要将旧文件混入新快照。

普通 Python 依赖按各子项目清单安装，历史工具依赖见根目录 `requirements-legacy.txt`。全量检查命令：

```powershell
npx.cmd --yes --package pyright@1.1.414 pyright --outputjson --pythonpath E:/Python/311/python.exe
```

源码资料只能帮助编辑器解析。ROS 节点、DDS 通信和生成接口的原生扩展仍须在真实 Linux ROS 环境运行，不能在 Windows 中直接使用这个缓存代替 ROS 安装。
