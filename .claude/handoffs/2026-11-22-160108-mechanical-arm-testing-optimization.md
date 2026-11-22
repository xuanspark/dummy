# Handoff: 机械臂测试与固件优化

## Session Metadata
- Created: 2026-11-22 16:01:08
- Project: D:\Desktop\t3
- Branch: master
- Session duration: 约 25 分钟（本次交接整理）

### Recent Commits (for context)
  - d7033c3 修复标定持久化并统一35子板固件
  - 352c131 完成四类STM32固件全量编译归档
  - 5d415d9 按规则归档示教版主控固件
  - ba42653 增加机械臂硬件示教状态机与位置同步
  - 871c7e0 按硬件冻结协议完善CAN恢复与上位机接口

## Handoff Chain

- **Continues from**: None (fresh start)
- **Supersedes**: None

> This is the first handoff for this task.

## Current State Summary

### 2026-11-22 运动测试后的最高优先级状态

**用户已切断驱动电源并确认机械臂完全停止。保持断电，不自动恢复、归位或继续高速测试。**

主控实际回读已更新为 `1.4.0`，低速逐轴现场确认正常，速度参数 10 和 15 的联合往返完成。参数 20、目标 `(30,30,120,30,30,30)°` 时 J4 失联，触发 `arm_feedback_timeout node=4 age_ms=1450`；故障后 5 轮查询 J4 持续离线，其余节点在线。用户在软件急停后反馈“灯亮着，在运动的”，因此软件急停没有可靠停止现场运动，最终由物理断电停止。本轮未通过，参数 30 未执行。

`LAST_ERR:67` 在首轮低速结束 STOP 后出现，后续保留；`CAN_DROP:0` 和 `ERROR:0` 不能证明无 CAN 故障。J4 失联后的 10.55° 为旧缓存，不得当作实时位置。手爪仍 `HAND_CAL:0`，尚未执行手爪开合、标定、示教或持久化测试。

离线发现：主控 `RunPose()` 只检查最后一个未完成节点的超时，存在被其他运动节点掩盖失联的风险；所检查的 42 子板入口未发现独立通信超时制动。失联根因未确定。本轮未修改固件源码；详细证据和原始日志见 `实机测试记录.md` 首节。

### 2026-11-22 17:58 现场核验补充

- COM3 只读回读确认主控仍为 `FW:1.3.0`，7 个节点均在线，20 轮通信检查和 21 项限制参数回读完成。当前急停、未使能、未归位、无活动任务或排队任务，串口已释放。
- 用户随后说明板卡应该仍是 28 批次，正在重新烧录；待配套更新 REF `ref.1122.0033`、35 `35motor11220029`、42 `42motor11220029` 后重新核验。不能将下方旧总结中的“全部烧录”作为当前已更新的证据。
- 用户确认现场已准备好，要求高速测试；先完成低速小幅验证，再逐步提速。尚未进行本轮运动、手爪开合、示教或持久化验收。具体证据见 `实机测试记录.md` 的本轮章节。
- 35 归档已平铺到 `out/35/`，重复的 `35hand11220029` 已删除，当前统一烧录包为 `out/35/35motor11220029/`。

当前工作已经从硬件代码修改转入实机综合测试与问题收敛阶段。最新代码提交为 `d7033c3`，本地、GitHub、云端 Gitea 和内网 Gitea 的 `master` 已同步；内网远程已改为 `ssh://git@git.local/xuans/dummy.git`，三处仓库已设为私有，测试分支已清理。机械臂曾出现一次 RGB 灯闪烁但关节无动作、手爪在线查询偶发 `NL`、参数和标定持久化需要复核等现象；之后速度 15 的六轴长跑 28 轮、84 个点位约 6 分钟，现场确认全程正常，未再次出现 RGB 闪烁而关节不动。硬件示教状态机已经加入源码并完成编译，但必须在现场完成示教进入、手动拖动、位置采集、退出同步和回放验证后才能验收。

## Codebase Understanding

## Architecture Overview

主控固件位于 `dummy/dummy-ref-core-fw`，通过 ASCII 串口协议接收查询、设置、运动、急停、暂停、示教和 RGB 等命令，再经 CAN 与 35/42 电机板通信。上位机位于 `host-pc`，后端负责串口和动作队列，前端提供运动、状态和示教接口。当前保留 REF、35motor、42motor 三个 STM32 工程；35motor 按拨码兼容关节和手爪节点。CAN 层已增加自动 Bus-Off 恢复、自动重发和错误诊断。

## Critical Files

| File | Purpose | Relevance |
|------|---------|-----------|
| `修改日志.md` | 版本、编译归档和实机结论 | 先查最新章节，区分已编译、已烧录和已验收 |
| `实机测试记录.md` | 串口日志、用户现场确认和未通过项目 | 当前测试的主要证据来源 |
| `编译指南.md` | 四类 STM32 和 ESP32 的编译、烧录、归档规则 | 重新编译或烧录前必须遵守 |
| `dummy/dummy-ref-core-fw/UserApp/protocols/ascii_protocol.cpp` | 主控 ASCII 命令、状态机和示教协议 | 排查命令拒绝、状态切换、示教和设置持久化 |
| `dummy/dummy-ref-core-fw/Robot/instances/dummy_robot.cpp` | 主控运动、位置同步和执行状态 | 排查队列、暂停、急停、恢复和示教退出同步 |
| `dummy/dummy-35motor-fw/UserApp/protocols/interface_can.cpp` | 35 电机板 CAN 协议和节点反馈 | 排查在线查询、CAN 重试和节点状态 |
| `host-pc/backend` | 上位机串口、动作队列和示教 API | 与硬件协议保持一致 |
| `host-pc/frontend` | 上位机界面和示教状态显示 | 后续上位机论证与功能验收 |

## Key Patterns Discovered

固件改动后需要三个 STM32 分别 Release 编译；编译产物按 `out/ref/`、`out/35/`、`out/42/` 归档，目录名使用版本或时间编号。35 子板统一固件直接放在 `out/35/35motor11220029/` 这样的版本目录下，不再设置 `motor/`、`hand/` 中间层。实机运动判定必须同时看现场实际运动、协议完成回包、位置回读和状态字段，不能只凭 `OK` 或 `CAN_DROP:0` 判定通过。所有实机测试结束后保持急停或按安全状态收尾，释放串口。

## Work Completed

## Tasks Finished

- [x] 修复并编译 CAN Bus-Off 自动恢复、自动重发和错误诊断逻辑。
- [x] 增加硬件示教状态机和位置同步协议：`!TEACH_ON`、`!TEACH_OFF`；示教状态允许位置查询，拒绝运动、手爪和调参动作。
- [x] 修复标定持久化并统一 35 子板固件，提交为 `d7033c3`。
- [x] 四类 STM32 全量 Release 编译通过；现场用户随后确认已完成全部固件烧录。
- [x] 完成六轴 30° 单点位、三轮联合连续运动、多命令连发、速度 10/15 和长跑实机测试；速度 15 长跑 28 轮、84 点位约 6 分钟，用户确认全程正常。
- [x] 完成云端、GitHub、内网仓库同步、私有化、SSH 指纹修复和内网 SSH 远程切换。

## Files Modified

| File | Changes | Rationale |
|------|---------|-----------|
| [no modified files detected] | | |

## Decisions Made

| Decision | Options Considered | Rationale |
|----------|-------------------|-----------|
| 内网 Git 使用 SSH 和 `git.local` | 保留 HTTP、使用固定 IP、使用 SSH 域名 | SSH 加密，且 Git 配置不绑定 DHCP 地址；Clash 的 `git.local` 映射仍需随 IP 变化更新 |
| 三处仓库设为私有 | 保持公开、只限制推送、全部私有 | 源码和固件工程不应匿名读取，三处已通过认证验证为私有 |
| 删除 `migration-test-20261122` | 保留测试分支、删除测试分支 | 测试已结束，避免旧代码继续被误用；删除前已确认 `master` 已同步 |
| 现场运动必须以实物和回读共同验收 | 只看协议回包、只看状态字段 | 过去出现过“运行/完成切换但电机不动”和 RGB 闪烁现象，单一信号不可靠 |

## Pending Work

## Immediate Next Steps

**以下旧的运动测试步骤暂缓。当前优先保持驱动断电，离线核查并验证主控逐节点反馈超时、子板通信失效保护及故障注入测试。保护问题未处理前，不执行 RESUME、START、HOME 或继续提速。现场恢复需重新确认机械状态与制动措施。**

1. 读取现场当前固件版本和状态，确认实际烧录的是哪一组归档；优先记录 `#ONLINE`、`#STATUS`、`#GETJPOS`、`#GETLPOS`、节点在线和 `CAN_DROP`。
2. 实测示教功能：`!TEACH_ON` 后确认六轴和手爪失能但编码器位置可读；人工拖动并周期采集位置；保存至少两个点位；`!TEACH_OFF` 后确认重新使能、当前位置保持和位置同步；再回放并测试急停/恢复。
3. 复测设置和持久化：`#OFFSET_J`、`!CALIBRATION`、`!HD_ZERO`、`!HD_POS`、PID、限位、速度上限、RGB 等设置，写入后重启再查询；重点确认旧记录中的 J2/J3 坐标异常、手爪端点掉电丢失和全开约 1° 误差是否已解决。
4. 复测手爪在线查询和长跑：在速度 15 下重复多轮急停、暂停、恢复和多命令连发，记录是否出现 `HD[7] NL`、`age=4294967295`、`CAN_DROP` 增长或 RGB 闪烁。
5. 通过后再进行带载、温升、电源压降、CAN 抗干扰、急停制动距离和长时间运行测试；这些测试尚未被当前运动长跑覆盖。

## Blockers/Open Questions

- [ ] 示教功能虽然已编译并据用户反馈完成烧录，但没有完整的现场实测证据。
- [ ] 最新烧录版本尚未通过 `#ONLINE`/`#STATUS` 现场回读确认；`out/ref/ref.1122.0033/` 和 `out/35/*11220029/` 是当前可见的较新产物，但不要仅凭文件存在断言设备已烧录该版本。
- [ ] 旧记录中的手爪偶发 `NL` 和设置持久化问题需要在 d7033c3 之后重新验证。
- [ ] 机械臂带载、温升、电源压降、外部抗干扰和制动距离没有完整验收数据。

## Deferred Items

- ESP32 未因本机缺少匹配的 ESP-IDF v6.0 环境而强行编译；除非后续确实涉及 ESP32 功能，否则保持现状。
- 不删除历史固件、构建目录和测试日志；它们用于追溯烧录版本和现场问题。
- 不在没有实机观察和安全准备时进行零点、标定或大幅度运动修改。

## Context for Resuming Agent

## Important Context

最新代码提交是 `d7033c3`，当前 Git 分支为 `master`，三处远程 `master` 均指向该提交。仓库远程为：GitHub `https://github.com/xuanspark/dummy.git`，云端 `https://git.pcux.cn/xuans/dummy-pid-rgb.git`，内网 `ssh://git@git.local/xuans/dummy.git`。内网 Git 的实际服务器曾为 `192.168.1.209`，IP 可能通过 DHCP 变化；Windows 上的 Clash Fake-IP 会把 `.local` 域名处理成 `198.18.x.x`，当前通过 Clash `hosts` 静态映射解决，服务器换 IP 后要更新 Clash 配置。

实机历史中最重要的异常是：RGB 灯闪烁但电机没有声音或运动；随后大幅 30° 运动、速度 15 长跑和逐轴测试均恢复正常，因此不能把一次正常长跑当成根因已确定。另一个高风险异常是手爪在线查询偶发 `NL`，曾出现 `age=4294967295ms`；`CAN_DROP:0` 不等于发送层没有失败。查询在线路径需要检查发送信号量等待、发送返回值、重试和反馈年龄。

示教协议已在主控源码中实现，但完整拖动示教的安全验收仍未完成。示教状态应保持电机失能、保留编码器反馈；退出时必须读取当前位置并同步保持点，避免重新使能瞬间回弹。测试中必须先确认急停、机械臂周围无障碍，再人工拖动。

当前工作区保留 35motor、42motor 和 REF 的未跟踪构建目录；35hand 目录已按统一工程决策删除，不要直接 `git add .`。

## Assumptions Made

- 用户已完成此前四类固件的现场烧录，但具体板卡版本仍需通过串口版本查询确认。
- 当前串口和机械臂可由下一会话重新连接；若 COM 号变化，先扫描设备，不要直接假定 COM3。
- `git.local` 的 Clash 映射仍指向当前内网 Git 服务器；若访问失败，先检查解析结果是否为真实内网 IP，而不是 `198.18.0.0/16`。

## Potential Gotchas

- Windows PowerShell 默认编码可能把中文 Git 日志和串口输出显示为乱码；运行 Python 工具时使用 UTF-8 模式，不能据乱码判断固件中文协议错误。
- 运行/完成状态切换不代表电机实际运动；每次必须让用户观察或使用位置连续回读确认。
- 急停、暂停、恢复期间队列语义不同：急停可能保留任务，暂停可能让当前动作完成后等待；不要用 `QUEUE:0` 单独判断没有待恢复动作。
- `!CALIBRATION`、`!HD_ZERO`、`#OFFSET_J` 会改写标定或零点，测试前记录原值，测试后确认是否需要重新标定。
- 不要把历史构建目录当成当前可烧录版本；BIN、HEX、ELF、MAP 必须来自同一归档目录。
- 远程仓库已设为私有，匿名 `git ls-remote` 失败是预期行为；使用 Git Credential Manager 或内网 SSH 密钥。

## Environment State

## Tools/Services Used

- Windows PowerShell、Git、CMake/Ninja、Python 测试脚本、串口测试工具、ST-Link/OpenOCD。
- 上位机后端位于 `host-pc/backend`，前端位于 `host-pc/frontend`；实机日志通常位于 `test/results/`。
- 内网 Gitea 通过 `git.local` 和 SSH 访问；Clash Verge 负责 Fake-IP/TUN，修改 `.local` 映射后需要重载配置和清理 DNS 缓存。

## Active Processes

- 本次交接结束时没有启动新的机械臂测试脚本、串口占用进程或浏览器调试窗口。下一会话开始前重新确认 COM 口、后端进程和设备急停状态。

## Environment Variables

- `PYTHONUTF8`：运行交接脚本时临时设置为 `1`，避免 Windows GBK 读取中文提交失败；下一会话可按需设置。

## Related Resources

- [修改日志.md](../../修改日志.md)
- [实机测试记录.md](../../实机测试记录.md)
- [编译指南.md](../../编译指南.md)
- [示教主控源码](../../dummy/dummy-ref-core-fw)
- [上位机后端](../../host-pc/backend)
- [上位机前端](../../host-pc/frontend)
- [当前交接文档目录](.)

---

**Security Reminder**: Before finalizing, run `validate_handoff.py` to check for accidental secret exposure.
