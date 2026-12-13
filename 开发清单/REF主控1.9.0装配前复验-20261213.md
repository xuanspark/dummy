# REF v1.9.0 装配前复验（2026-12-13）

源码基线 7e34094，归档 ref.12130003 四件 SHA256 与[构建记录](任务清单-八字段示教协议.md)一致。COM3，115200，主控报告 FW:1.9.0、BUILD:Dec 13 2026 15:00:06、GROUP8:1。未逐字节回读芯片 Flash，未更换子板固件。

## 需求与任务

- [✓] 核对版本、七节点在线、限值和 PID；保留串口原始日志及逐事务记录。
- [✓] 审查指令分派、动作队列、手爪换算、示教切换、状态回读；离线编译运行 group_motion、teach_commands、rgb_memory 三套断言，共享串口层 pytest 81 项通过。
- [✓] 空载 START、HOME、逐轴往返、手爪和编辑示教、旧命令与新组兼容。
- [✓] 托稳后进入拖动，静止采集三组，原位切换编辑并退出。
- [✓] 操作者确认松手稳定、区域清空后 !CLOSE 收尾，REST、失能、无故障、队列为空，COM3 已释放。
- [!] 不以非法参数被拒代替参数写入、重标定、复位和带物验收。

## 分项实测

按 ascii_protocol.cpp 的 Tag 表、三个直接状态命令和三个运动前缀计数（兼容别名单列），50 个入口全部触达，30 个至少有一次正常返回，20 个仅拒绝。315 条 TX 与事务记录按顺序、编号、命令逐条一致：266 条正常返回，37 条 bad_args、10 条 not_enabled、2 条 state=NORMAL，均符合测试预期。100 份状态快照均无故障、CAN_DROP 为零，未见发送超时、添加失败、中止或错误计数。快照不证明物理丢包率为零。

| 指令 | 本轮覆盖 |
|---|---|
| #STATUS、#ONLINE、#GETJPOS、#GETLPOS、#GETSPEED、#GETCMDMODE | 正常查询；初始 REST、速度 45、模式 2 |
| #GETLIMIT、#GETPID、#GET_DCE、GETPID | 七节点 21 项限值和 28 项 PID，兼容查询；另逐节点查在线、限值和 PID |
| !PAUSE、!STOP、!RESUME | 空闲失能下分别进入 PAUSED 和 EMERGENCY_STOP，均恢复 NORMAL；未测运动中制动 |
| !START、!HOME | START 使能并保持 REST，HOME 到 0,0,90,0,0,0 |
| !HD_O、!HD_C、!HD_POS 50 | 张开建立参考、空载闭合、50% 回读 49.50% |
| !TEACH_EDIT、#TEACH_POINT、!TEACH_OFF | 编辑进入、七通道采点及退出。普通模式拒绝采点和重复退出 |
| !TEACH_ON、!TEACH_DRAG、!TEACH_EDIT、!TEACH_OFF | 默认进入 DRAG，重复 DRAG 仍失能。第 15～17 组开度均 99.14%，第 17 与恢复使能后第 18 组七通道显示值一致，七节点均 finished=1。只测 HOME 托稳静止切换 |
| & 六、七字段 | 同姿态六字段；七字段速度 5，J1～J6 分别从 HOME 正向 1° 再回 HOME，12 次回读均在 0.5° 内 |
| & 八字段 | 编辑模式 11 组，普通模式另做 J1 到 1° 配 1:50、回 0° 配 1 两组 |
| !CLOSE | 回 REST 后收爪失能，最终六轴 0、−74.99、180、0、0、0.01° |
| #CMDMODE、#GETCMDMODE | 失能切换 1、3、4、2，逐次回读一致。最终模式 2；当前速度从 45 变为最后运动设定 5 |
| !RGB_OFF、!RGB_ON、!RGB_MODE、!RGB_CUSTOM | 开关回读一致，0～11 逐项回读，8 由自定义 100 100 100 进入，最终开灯、模式 11。未逐项目视或冷启动核验 |

收尾后 PID 全量复读一致，21 项配置限值未变；实时 APPLIED 速度 J2 从 0.833320 到 0.833379、J3 从 1 到 0.999980。

编辑示教按 0、1、2、1、0 顺序，回读开度为 0.28%、99.99%、0.30%、100%、0.30%。空夹 ACTION:2 H:0。比例组 1:1、1:50、1:50、0:1、0:30、0:100 分别回读 0.98%、50.06%、50.06%、98.94%、70.25%、0.51%。两次相同组耗时 386 和 26 ms，各保留一组。数据为编码器换算，不是外部量具测量；未抓取底层总线证明重复指令发送次数。

15:09:24 至 15:10:01 收发累计计数同时回退，操作者确认期间操作过 ST-Link，不能归因为自发复位。其后 32 次连续查询未再回退。原始数据目录：测试结果/REF全检-190-1797145693636。会话重连后事务号可能重复，按日志时间和文件行序匹配。

## 未覆盖项与审查发现

- 除下列前期 35 次 bad_args，另有 @ 和 > 各拒绝一次八字段。失能时 !HD_EN、!HD_DIS、!RESET、!CALIBRATION、!TEACH_ON、!TEACH_EDIT、!TEACH_DRAG、!HOME、!CLOSE 和八字段组均返回 not_enabled。
- 仅验证拒绝的 20 个入口：!CALIBRATION、!HD_DIS、!HD_EN、!HD_I、!HD_ZERO、!RESET、#ACC_J、#I_LIMIT_J、#OFFSET_J、#REBOOT、#SETLIMIT、#SETPID、#SET_DCE_KD、#SET_DCE_KI、#SET_DCE_KP、#SET_DCE_KV、#SPEED_J、>、@、SETPID。

- 35 次 bad_args：八字段 12 次、手爪位置 2 次、限值和 PID 非法查询各 1 次；其余为 #SETLIMIT、#SETPID、SETPID、#SET_DCE_KP/KI/KD/KV、#ACC_J、#SPEED_J、#I_LIMIT_J、#OFFSET_J、#REBOOT、#CMDMODE、!HD_I、!RGB_MODE、!RGB_CUSTOM、!HD_ZERO、!CALIBRATION、!RESET 的无效参数。未改写节点参数、标定和零偏，未主动重启。
- 串口回执含义有差异：普通模式 1:50 的 Move OK 返回 H:-1，而 #GETJPOS 返回 H:1。dummy_robot.h 的 GetState 按最后方向返回旧三态；不可据此判断全开。应以标定后的开度和有效标志为准。
- dummy_robot.cpp 的 SetRGBMode 修改内存后写入存储；ascii_protocol.cpp 的模式及自定义颜色分支直接返回 OK，不能证明掉电保存成功。自定义色只见写入内存。未做本版本断电验收。
- #SETLIMIT 和 #SETPID 多参数逐项保存；中途失败时前面的项可能已经生效。#GETPID 即使部分节点 NL 仍会返回末行 OK，应逐项核对。
- 未进行全行程、带物保持、运动中断线、运动中急停、调参模式运动、@ 笛卡尔轨迹和长时负载试验。此次审查聚焦 REF 串口至执行链，未逐行审计全部驱动库及各子板。
