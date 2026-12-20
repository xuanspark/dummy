# `#STATUS` 待改进返回值清单

## 1. 当前问题

当前 `#STATUS` 同时返回运行状态、固件信息、手爪信息、节点反馈和 CAN 调试计数。一次查询通常返回 14～17 行，正常运行时也会带上大量不常用的累计计数。

当前示例：

```text
Status OK STATE:NORMAL CAN_RX:1219627 CAN_DROP:0 HAND_CAL:1 CLOSED:0.00 OPENED:-193.90
CAN_TX TRY:1219755 SENT:1219634 TIMEOUT:0 ADD_FAIL:0 POLICY:0 COMPLETE:1219633 ABORT:0 ERROR:0 LAST_ERR:0 LAST_NODE:1 LAST_CMD:35
FW:1.11.5 BUILD:Dec 19 2026 12:59:38 TEACH_MODE:OFF RGB_ENABLED:0 RGB_MODE:8 GROUP8:1 HAND_PAIR:2
FAULT:none NODE:0 AGE_MS:0 ERROR_DEG:0.00 FINISHED:0 STALLED:0
ENABLED:0 HOMED:0 ACTIVE:0 QUEUE:0
CAN_BUS CALLBACKS:0 TEC:0 REC:0 WARN:0 PASSIVE:0 OFFLINE:0
CAN_ANGLE MERGED:122 EXPIRED:0
GRIP HAND_VALID:0
HAND_REF:0 HAND_REASON:reference_required
J[1] OL age=5ms angle=-0.00 finished=0 stalled=0
...
HD[7] OL age=2ms angle=-0.43 finished=0 stalled=0
Status End
```

## 2. 精简目标

- 正常状态查询只保留上位机判断状态所需的字段。
- 每个节点继续单独占一行，保留在线状态、反馈年龄、角度、完成和堵转标记。
- CAN 发送累计计数、错误寄存器和角度合并计数不再随普通状态查询返回。
- 故障原因和节点故障信息继续保留，不能影响故障定位。
- 需要完整诊断时，使用独立的调试查询或调试参数返回完整计数。

## 3. 建议的普通 `#STATUS` 返回格式

建议将正常状态压缩为以下结构：

```text
Status OK STATE:NORMAL ENABLED:0 HOMED:0 ACTIVE:0 QUEUE:0 HAND_CAL:1 HAND_REF:0 HAND_REASON:reference_required CLOSED:0.00 OPENED:-193.90
FW:1.11.5 TEACH_MODE:OFF RGB_ENABLED:0 RGB_MODE:8 GROUP8:1 HAND_PAIR:2
FAULT:none NODE:0 AGE_MS:0 ERROR_DEG:0.00 FINISHED:0 STALLED:0
J[1] OL age=5ms angle=-0.00 finished=0 stalled=0
J[2] OL age=0ms angle=0.26 finished=0 stalled=0
J[3] OL age=16ms angle=0.20 finished=0 stalled=0
J[4] OL age=14ms angle=-0.00 finished=0 stalled=0
J[5] OL age=12ms angle=0.02 finished=0 stalled=0
J[6] OL age=10ms angle=-0.00 finished=0 stalled=0
HD[7] OL age=2ms angle=-0.43 finished=0 stalled=0
Status End
```

这样可以删除以下普通返回行：

- `CAN_TX ...`：发送累计统计和最后一帧信息。
- `CAN_BUS ...`：CAN 错误寄存器快照。
- `CAN_ANGLE ...`：角度合并与过期计数。
- `GRIP ...`：手爪反馈已经由 `#GETJPOS` 返回，状态查询不再重复发送。

普通状态仍保留以下字段，因为页面或安全判断会使用：

- `STATE`、`ENABLED`、`HOMED`、`ACTIVE`、`QUEUE`。
- `HAND_CAL`、`HAND_REF`、`HAND_REASON`、`CLOSED`、`OPENED`。
- `FW`、`TEACH_MODE`、`RGB_ENABLED`、`RGB_MODE`、`GROUP8`、`HAND_PAIR`。
- `FAULT` 行和 `J[1]`～`HD[7]` 节点行。

## 4. 完整诊断返回

建议保留完整数据，但改为显式调试查询，例如：

```text
#STATUS DEBUG
```

完整诊断继续返回：

```text
CAN_TX TRY:<N> SENT:<N> TIMEOUT:<N> ADD_FAIL:<N> POLICY:<N> COMPLETE:<N> ABORT:<N> ERROR:<N> LAST_ERR:<N> LAST_NODE:<N> LAST_CMD:<N>
CAN_BUS CALLBACKS:<N> TEC:<N> REC:<N> WARN:<0|1> PASSIVE:<0|1> OFFLINE:<0|1>
CAN_ANGLE MERGED:<N> EXPIRED:<N>
CAN_EVENT MS:<N> ESR:<HEX> TSR:<HEX> TIR:<HEX>,<HEX>,<HEX>
```

如果不新增 `#STATUS DEBUG`，也可以约定普通 `#STATUS` 只在出现非零 CAN 错误、故障或堵转时附加这些行。该方案需要明确触发条件，避免正常查询再次变长。

## 5. 不建议的改法

- 不建议把 7 个节点合并到同一行。当前四个版本都按独立的 `J[n]`/`HD[n]` 行解析，合并会增加解析风险。
- 不建议删除 `FAULT` 行。故障原因、故障节点、反馈年龄和堵转标记用于页面状态和问题排查。
- 不建议删除 `age`。维护操作会用反馈年龄判断节点是否新鲜。
- 不建议把累计 CAN 计数直接丢弃。应保留调试查询或日志记录入口。

## 6. 待确认项目

- [ ] 普通 `#STATUS` 是否采用第 3 节的精简格式。
- [ ] 是否新增 `#STATUS DEBUG` 保留 CAN_TX、CAN_BUS、CAN_ANGLE 和 CAN_EVENT。
- [ ] 是否在普通状态出现非零错误时自动附加调试行。
- [ ] 是否保留 `GRIP` 行，还是完全由 `#GETJPOS` 提供手爪反馈。
- [ ] 是否保留 `BUILD:<DATE> <TIME>`，还是只保留 `FW:<VERSION>`。
- [ ] 是否继续保留 `Status End` 结束标记。
- [ ] 是否同步修改固件、Python 普通版、Python ROS 版、Rust 普通版、Rust ROS 版解析器、终端显示、测试和命令返回值文档。

## 7. 修改影响

确认格式后，需要同步检查：

1. 固件 `#STATUS` 输出逻辑及调试查询入口。
2. Python 普通版、Python ROS 版和 Rust ROS 版状态解析器。
3. Rust 普通版 `decode` 逻辑。
4. 四个版本的终端结束标记和错误显示。
5. 状态查询、节点离线、手爪未标定、CAN 错误和堵转测试。
6. `开发清单/命令返回值清单.md` 中的 `#STATUS` 示例。

在格式确认前，不修改固件和上位机源码。
