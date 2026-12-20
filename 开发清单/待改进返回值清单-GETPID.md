# `#GETPID` 待改进返回值清单

## 1. 当前命令

```text
#GETPID all
```

当前返回 7 个节点的 KP、KI、KD、KV 参数。每个节点占 5 行，最后使用统一结束行。

## 2. 当前原始返回格式

```text
J1  OL:
KP:1200
KI:250
KD:300
KV:105
J2  OL:
KP:2000
KI:50
KD:300
KV:120
...
J7  OL:
KP:200
KI:3
KD:2
KV:80
GetPid OK STATE:NORMAL
```

当前结构的问题：

- 7 个节点各占 5 行，完整查询至少返回 36 行。
- 节点状态和四个参数被拆开，日志中不容易快速对应。
- 上位机必须维护当前节点上下文，解析和显示逻辑较复杂。
- 离线节点的参数行容易和上一个节点混淆，需要明确边界。

## 3. 建议格式：一行一个节点

建议保留完整字段名和 `OL`/`NL` 状态，每个节点只占一行：

```text
J1 OL KP:1200 KI:250 KD:300 KV:105
J2 OL KP:2000 KI:50 KD:300 KV:120
J3 OL KP:2000 KI:200 KD:300 KV:120
J4 OL KP:2000 KI:200 KD:300 KV:120
J5 OL KP:1000 KI:300 KD:250 KV:80
J6 OL KP:200 KI:300 KD:250 KV:80
J7 OL KP:200 KI:3 KD:2 KV:80
GetPid OK STATE:NORMAL
```

建议约定：

- `J1`～`J7` 表示节点编号。
- `OL` 表示节点在线，`NL` 表示节点离线。
- `KP`、`KI`、`KD`、`KV` 保留完整参数名称。
- 参数仍使用 `KEY:VALUE` 形式，便于现有日志阅读和解析。
- `GetPid OK STATE:<STATE>` 继续作为统一结束标记。
- `#GETPID all` 返回 8 行：7 行节点数据和 1 行结束标记。

## 4. 离线节点格式

建议离线时不输出该节点的旧参数，避免把缓存值误认为设备当前值：

```text
J4 NL
```

如果需要返回离线原因，建议另行增加固定字段，不混入旧 PID 值，例如：

```text
J4 NL REASON:timeout
```

是否增加 `REASON` 字段待确认。

## 5. 单节点和单参数查询

建议沿用同一行格式，避免不同查询使用不同解析规则：

```text
#GETPID 3
J3 OL KP:2000 KI:200 KD:300 KV:120
GetPid OK STATE:NORMAL
```

```text
#GETPID 3 KP
J3 OL KP:2000
GetPid OK STATE:NORMAL
```

离线单节点查询建议返回：

```text
#GETPID 3
J3 NL
GetPid OK STATE:NORMAL
```

## 6. 待确认项目

- [ ] 是否采用“一行一个节点”的格式。
- [ ] 是否保留 `OL`/`NL` 状态字段。
- [ ] 是否保留完整参数名称 `KP`、`KI`、`KD`、`KV`。
- [ ] 是否保留 `GetPid OK STATE:<STATE>` 结束标记。
- [ ] 离线节点是否只返回 `J<n> NL`，不返回旧参数。
- [ ] 是否增加离线原因字段，例如 `REASON:timeout`。
- [ ] 单节点查询是否沿用同一行格式。
- [ ] 单参数查询是否只返回请求的参数。
- [ ] 是否需要继续兼容旧的多行返回格式。
- [ ] 是否同步修改固件、Python 普通版、Python ROS 版、Rust 普通版、Rust ROS 版解析器、终端显示、测试和命令返回值文档。

## 7. 修改影响

确认格式后，需要同步修改：

1. 固件 `#GETPID` 输出逻辑。
2. Python 共用维护解析器和 Python ROS 版复制解析器。
3. Rust 普通版和 Rust ROS 版返回值解析器。
4. 普通版、ROS 版和测试版终端显示逻辑。
5. 单元测试、离线模拟返回值和实机回读记录。
6. `开发清单/命令返回值清单.md` 中的 `#GETPID` 示例。

在格式确认前，不修改固件和上位机源码。
