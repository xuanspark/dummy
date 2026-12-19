# 通信接口

版本：0.7.1。自定义点位角度使用度；标准 `/joint_states` 使用弧度。

## ROS 2 接口

| 类型 | 名称 | 接口类型 | 所属节点与用途 |
|---|---|---|---|
| Topic | `/joint_states` | `sensor_msgs/msg/JointState` | 驱动发布六轴位置；传感器 QoS，不伪造速度或力矩 |
| Topic | `/robot/status` | `robot_interfaces/msg/RobotStatus` | 驱动发布模拟标识、连接、使能、示教、位置与手爪开度 |
| Topic | `/task/status` | `robot_interfaces/msg/TaskStatus` | 调度发布任务进度和周期心跳 |
| Service | `/robot/get_limits` | `robot_interfaces/srv/GetLimits` | 查询软件关节限位 |
| Service | `/robot/set_parameter` | `robot_interfaces/srv/SetParameter` | 设置节点 ACC、SPEED、CURRENT、KP、KI、KD、KV 参数；节点 0 表示全部节点 |
| Service | `/robot/set_teach_mode` | `robot_interfaces/srv/SetTeachMode` | 调度检查互斥后调用驱动切换示教 |
| Service | `/driver/set_teach_mode` | `robot_interfaces/srv/SetTeachMode` | 驱动内部接口，业务客户端不得绕过调度调用 |
| Service | `/task/control` | `robot_interfaces/srv/ControlTask` | 指定任务的 pause、resume、stop |
| Service | `/bridge/task_control` | `robot_interfaces/srv/ControlTask` | ROS 2 桥接节点调用 FastAPI 控制任务 |
| Action | `/robot/execute_step` | `robot_interfaces/action/ExecuteStep` | 单点动作与手爪，内部接口，由调度调用 |
| Action | `/task/execute_program` | `robot_interfaces/action/ExecuteProgram` | 程序执行、循环、进度与最终结果 |
| Topic | `/bridge/fastapi_health` | `std_msgs/msg/String` | ROS 2 桥接节点发布 FastAPI 健康状态 |
| Topic | `/bridge/robot_status` | `robot_interfaces/msg/RobotStatus` | ROS 2 桥接节点转发 FastAPI 设备状态 |

停止通过控制 Service 请求，Action 最终状态为 ABORTED，业务结果为 stopped；取消使用 ROS 2 Action 的取消接口，最终状态为 CANCELED。接收请求只说明已接受，完成以 Action Result 为准。当前设备为软件模拟器，此语义不代表真实固件已经具有同样的取消能力。

默认以 50 ms 周期发布设备状态，500 ms 周期发布任务心跳。驱动状态超过 2 秒未更新、任务接收超过 5 秒未确认、执行中调度心跳超过 3 秒未更新时，网关标记执行中断并要求核对。调度等待单点结果超过 190 秒或取消超过 5 秒未确认时，锁定后续任务；不自动重发动作。

从 robot_nodes 0.3.6 起，程序的 pause 和 resume 只控制调度器。派发前暂停会拦住该点；已派发的点位完成六轴和手爪动作后才暂停，期间单点超时仍生效。停留中暂停会冻结计时。等任务反馈 paused 再继续，此时主控可以是 NORMAL、空闲且队列为零。继续时仅执行剩余停留及后续点位，不发送设备恢复指令。需要立即制动时不能用程序暂停替代急停。

## 点位与任务字段

`TeachPoint` 包含 `joints_deg[6]`、`hand_action`、`hand_percent`、`speed`、`dwell_ms`。手爪动作取 none、open、close、percent。数据库还保存点位类型、记录时间和备注。

拖动采点接口 `POST /api/programs/{id}/record` 接受布尔查询参数 `include_hand`，默认 `true`，页面也默认勾选采集。为 `true` 时要求有效手爪反馈及标定，存储实际开度与 `hand_action="percent"`；为 `false` 时不要求手爪开度标定，保存 `hand_action="none"`。后者的 `hand_percent=0` 仅为旧模型占位，不是闭合命令。

程序中重复的手爪目标不会删除或改成none。每点六轴动作结束后，串口适配器读取最新开度，按现有协议的整数百分比舍入后与目标比较；相同则跳过该点手爪动作，有变化才执行。0同样适用。无有效开度反馈时，百分比回放报错，不能当成未变化；到位检查的2%容差不用于跳过判断。`open`在本次连接尚未建立参考时仍须由固件确认，不能仅凭反馈推定参考已建立。

HOME等长请求等待期间，`!PAUSE`、`!RESUME`、`!STOP`不受普通设备操作互斥锁阻挡，普通运动仍互斥。任务存在时，暂停与恢复继续通过任务控制接口；解除急停要求无活动任务、无残留动作或队列、无故障，页面另行确认，不自动重放。恢复确认期间任务或设备状态改变会拒绝旧确认。

`ExecuteProgram.Goal` 包含任务编号、完整点位快照、循环次数、速度倍率和从 0 开始的起始下标。每轮都执行起始下标到末尾的片段，不是只在第一轮跳过前段。一次只接受一个活动程序，多程序提交被拒绝，不存在持久化多程序队列。

`Feedback` 包含执行状态、当前点下标、当前循环、已完成点数、已用时间和说明。`Result` 包含最终业务状态、完成点数和说明。

## HTTP 接口

| 方法 | 路径 | 用途 |
|---|---|---|
| GET | `/api/health` | 版本和实际运行模式 |
| GET | `/api/status` | 设备状态及当前任务编号 |
| GET / PUT | `/api/settings` | 示教设置读写 |
| GET | `/api/settings/limits` | 软件六轴限位 |
| GET / POST | `/api/programs` | 程序列表、新建程序 |
| GET / PUT | `/api/programs/{id}` | 程序读取、带 expected_revision 的整体更新 |
| POST | `/api/programs/{id}/record` | 示教状态下记录一个当前位置并保存 |
| POST | `/api/programs/{id}/run` | 保存任务快照后提交 Action |
| POST | `/api/teach/mode` | 切换示教状态，字段 enabled |
| POST | `/api/motion` | 单点运动，同样经过任务调度，受编辑限速约束 |
| GET | `/api/tasks` | 最近 100 条任务记录 |
| GET | `/api/tasks/{id}` | 任务快照、进度和完整事件列表 |
| POST | `/api/tasks/{id}/control` | pause、resume、stop、cancel |
| WebSocket | `/ws/status` | 每 200 ms 推送设备状态与当前任务 |

普通版1.5.1和ROS版0.7.1的共用工作台已接入同源 `/ws/status`。HTTP页面使用WS，HTTPS页面使用WSS。消息为 `{ "type": "status", "robot": {...}, "task": {...} }`；无活动任务时 `task` 为 `null`。有效推送驱动设备、任务、暂停、急停和故障显示，控制指令继续走HTTP。

页面收到首条有效消息后显示“WebSocket已连接”。断线、连接失败或3秒没有有效消息时转为HTTP兜底，并按1、2、4、8、15秒间隔重连；重连只订阅状态，不重发任何控制动作。兜底约每秒查询状态；WebSocket正常时不周期查询 `/api/status` 和活动任务。健康信息每10秒读取，实机增量日志约每秒读取。任务离开活动状态但页面尚无最终结果时，通过HTTP补取终态。HTTP请求耗时会延长下一轮间隔，不并发堆积轮询。

旧HTTP状态响应不得覆盖期间收到的新推送；旧任务响应不得覆盖已经更新或切换的任务。状态通道中断先撤销旧在线反馈，等待HTTP或新推送恢复。页面卸载后关闭WebSocket及重连、轮询定时器。软件验证与实机证据分别记录，见 [双版WebSocket接入验收](../../开发清单/双版WebSocket接入验收.md)。

`fastapi_bridge` 使用标准库 HTTP 客户端调用 `/api/health` 和 `/api/status`，用于验证 ROS 2 节点到 FastAPI 的通信链路。桥接节点通过 `base_url` 参数配置后端地址。

错误：参数或状态不允许返回 422，不存在的记录返回 404，ROS 2 请求超时返回 503。程序更新必须带最新的 `expected_revision`，旧版本保存会被拒绝。

## SQLite 数据

| 表 | 内容 |
|---|---|
| programs | 名称、备注、版本号、创建与更新时间 |
| points | 程序编号、顺序和完整点位 JSON |
| settings | 设置键值 |
| tasks | 任务编号、不可变程序快照、运行模式、状态、时间、最新进度 |
| task_events | 任务编号、事件时间、状态及说明 |

数据库默认在 `backend/data/teach.db`，可用 `TEACH_DB_PATH` 指定。时间按 UTC ISO 8601 保存，前端使用浏览器本地时区显示。网关重启把非终态任务标记为 interrupted，不自动恢复运动。日志中的模拟标识、运行模式必须在论文测试汇总时保留。
