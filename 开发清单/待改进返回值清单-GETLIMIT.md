# `#GETLIMIT` 待改进返回值清单

## 1. 当前命令

```text
#GETLIMIT all
```

当前命令查询 1～7 号节点的全部运动限制参数：

- `ACC`：加速度限制
- `SPEED`：速度限制
- `CURRENT`：电流限制

## 2. 当前原始返回

设备当前按“一个参数一行”返回：

```text
GetLimit Begin STATE:NORMAL
LIMIT NODE:1 ACC:10.000000 APPLIED:10.000000
LIMIT NODE:1 SPEED:30.000000 APPLIED:30.000000
LIMIT NODE:1 CURRENT:2.000000 APPLIED:2.000000
...
LIMIT NODE:7 CURRENT:1.000000 APPLIED:1.000000
GetLimit End
```

当前结构为：

- `GetLimit Begin`：多行返回开始标记
- 7 个节点 × 3 个参数：共 21 行参数数据
- `GetLimit End`：多行返回结束标记
- 串口总计 23 行

`APPLIED` 表示底层驱动实际采用的值。配置值与实际值存在极小差异时，通常来自浮点换算、CAN 传输或驱动参数量化。

## 3. 候选改进格式

### 方案 A：每个节点一行，保留完整字段

```text
GetLimit Begin STATE:NORMAL
LIMIT NODE:1 ACC:10.000000 APPLIED:10.000000 SPEED:30.000000 APPLIED:30.000000 CURRENT:2.000000 APPLIED:2.000000
LIMIT NODE:2 ACC:10.000000 APPLIED:9.999981 SPEED:30.000000 APPLIED:30.000000 CURRENT:1.000000 APPLIED:1.000000
...
LIMIT NODE:7 ACC:100.000000 APPLIED:100.000000 SPEED:30.000000 APPLIED:30.000000 CURRENT:1.000000 APPLIED:1.000000
GetLimit End
```

结果为 7 行节点数据，协议头尾仍保留，串口总计 9 行。

优点：字段含义清楚，兼容现有命名，适合日志和故障排查。

待确认：重复出现的 `APPLIED` 是否接受。

### 方案 B：每个节点一行，使用配置值/生效值成对表示

```text
GetLimit Begin STATE:NORMAL
LIMIT NODE:1 ACC:10.000000/10.000000 SPEED:30.000000/30.000000 CURRENT:2.000000/2.000000
LIMIT NODE:2 ACC:10.000000/9.999981 SPEED:30.000000/30.000000 CURRENT:1.000000/1.000000
...
LIMIT NODE:7 ACC:100.000000/100.000000 SPEED:30.000000/30.000000 CURRENT:1.000000/1.000000
GetLimit End
```

约定每一对数值的顺序为：`配置值/实际生效值`。

优点：比方案 A 短，仍能保留 `APPLIED` 的信息。

待确认：是否接受通过位置理解两个数值的含义。

### 方案 C：紧凑字段名

```text
LIMIT 1 ACC:10/10 SPD:30/30 CUR:2/2
```

约定：

- `ACC`：加速度
- `SPD`：速度
- `CUR`：电流
- 每个参数后的两个数值仍为“配置值/实际生效值”

优点：传输内容最短。

缺点：协议可读性降低，现有解析器、测试和文档都需要整体改造。

## 4. 逐项待确认

- [ ] 是否改成“每个节点三个参数一行”。
- [ ] 是否保留 `GetLimit Begin` 和 `GetLimit End`。
- [ ] 是否保留 `NODE` 字段名称。
- [ ] 是否保留完整参数名 `SPEED`、`CURRENT`。
- [ ] `APPLIED` 是否继续使用完整字段名。
- [ ] 是否接受 `配置值/实际生效值` 的成对写法。
- [ ] 小数位数是否仍由固件返回 6 位，上位机只显示 2 位。
- [ ] 节点离线时使用 `NL`，还是返回空值和错误信息。
- [ ] 查询单节点时是否沿用相同格式。
- [ ] 是否需要保留旧格式兼容解析。
- [ ] 是否需要同步修改普通版、Python ROS 版、Rust 普通版、Rust ROS 版。
- [ ] 是否需要同步修改固件、协议文档、自动化测试和实机测试记录。

## 5. 相关错误返回

当前错误返回：

```text
GetLimit Error: bad_args
GetLimit Error: read_failed state:NORMAL
```

建议暂时保留错误返回格式，先只调整成功返回的数据行结构，避免把错误诊断和正常数据混在一起。

## 6. 修改影响

如果修改固件原生输出，必须同步更新：

1. 固件 `#GETLIMIT` 输出逻辑。
2. Python 版返回值解析器。
3. Rust ROS 工作区中的返回值解析器。
4. 普通版和 ROS 版的终端分组逻辑。
5. 返回值清单、单元测试和实机回读测试。

在用户确认格式前，不修改固件和上位机代码。

