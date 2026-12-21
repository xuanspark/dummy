// ============================================================================
//  dummy_robot.h —— Dummy 六轴机器人对象定义
// ----------------------------------------------------------------------------
//  - 汇总关节电机、手爪、运动学、命令队列、RGB 自动模式等核心状态
//  - 定义 NORMAL / EMERGENCY_STOP / PAUSED 三态运行状态机
//  - 对外提供 MoveJ、MoveL、Homing、Resting 以及系统命令入口
// ============================================================================

#ifndef REF_STM32F4_FW_DUMMY_ROBOT_H
#define REF_STM32F4_FW_DUMMY_ROBOT_H

#include "algorithms/kinematic/6dof_kinematic.h"
#include "actuators/ctrl_step/ctrl_step.hpp"
#include "string"
#include "rgb.hpp"
#include "rgb_memory.hpp"
#include "runtime_failure.hpp"
#include "pending_actions.hpp"
#include "hand_release.hpp"
#define ALL 0

// EEPROM 地址分配
#define EEPROM_ADDR_RGB_MODE   0x00   // 1 byte: rgbMode (0~11)
#define EEPROM_ADDR_HAND_CALIBRATION 0x20 // 手爪标定记录：magic、端点和校验值

/*
  |   PARAMS   | `current_limit` | `acceleration` | `dce_kp` | `dce_kv` | `dce_ki` | `dce_kd` |
  | ---------- | --------------- | -------------- | -------- | -------- | -------- | -------- |
  | **Joint1** | 2               | 30             | 1000     | 80       | 200      | 250      |
  | **Joint2** | 2               | 30             | 1000     | 80       | 200      | 200      |
  | **Joint3** | 2               | 30             | 1500     | 80       | 200      | 250      |
  | **Joint4** | 2               | 30             | 1000     | 80       | 200      | 250      |
  | **Joint5** | 2               | 30             | 1000     | 80       | 200      | 250      |
  | **Joint6** | 2               | 30             | 1000     | 80       | 200      | 250      |
 */


class StepHand : public CtrlStepMotor {
public:

    // 精简构造函数：只保留必要的CAN接口和电机ID参数
    StepHand(CAN_HandleTypeDef* hcan, uint8_t id)
            : CtrlStepMotor(hcan, id, false, 8, -115, 115) // 固定参数：inverse=false, reduction=1, 角度范围0-100
    {
    }

    // 手爪独立的使能标志（与基类 state 解耦：基类 state 会被位置回调覆盖成 FINISH/RUNNING）
    bool enabledFlag = false;
    bool SetEnable(bool _enable)
    {
        if (!CtrlStepMotor::SetEnable(_enable)) return false;
        ClearClosingContact();
        enabledFlag = _enable;
        return true;
    }

    float current=0.7;
    // 张开到限位后的保持电流（A）：轻贴限位即可，避免以额定电流顶限位发热。
    float holdCurrent=0.2;

    // 动作完成后的电流保持：闭合保持动作电流（与原版一致，防止夹持物掉落），张开只保持小电流。
    bool HoldWithCurrent(bool closing)
    {
        const float hold = holdCurrent < current ? holdCurrent : current;
        return SetCurrentSetPoint(closing ? current : -hold);
    }

    float OpenedAngle=-115;
    float ClosedAngle=115;

    //限速 控制位置
    void SetAngleWithSpeedLimit (float _angle)
    {
        float ag= ClosedAngle+_angle*2;
        SetAngleWithVelocityLimit(ag,70);
    }

    bool SetPercentToAngle(float _percent, bool closing)
    {
        // 约定：_percent = 0 → 完全关闭，_percent = 100 → 完全张开
        // 公式自适应任意符号的 OpenedAngle / ClosedAngle（不依赖固定 230° 行程）
        float angle_ = ClosedAngle + (_percent / 100.0f) * (OpenedAngle - ClosedAngle);
        // 速度限制 10 r/s：手爪 dce_kp=195 偏低、负载较大，过快会让位置环跟不上软轨迹
        // 触发 300 ms 估计速度阈值堵转保护，电机被 driver->Sleep() 切断，看起来"几乎不动 + LED 闪烁"。
        if (!SetAngleWithVelocityLimit(angle_, 10)) return false;
        currentClosing = false;
        lastCloseRequested = closing;
        return true;
    }
    //电流控制位置：inverse > 0 = 闭合（+电流），inverse < 0 = 张开（-电流）
    bool SetAngleWithCurrentLimit(float inverse)
    {
        if (!SetCurrentSetPoint(inverse*current)) return false;
        currentClosing = false;
        lastCloseRequested = (inverse > 0);
        return true;
    }
    volatile HandRelease::Drive drive = HandRelease::Drive::Invalid;
    volatile HandRelease::Hold confirmedHold = HandRelease::Hold::None;
    void OnHandStatus(bool finished, bool stalled, uint8_t raw, uint8_t flags)
    {
        drive = HandRelease::decode(finished, stalled, raw, flags);
        // 短暂丢失保持后，即便又变回 FINISH，也不能当作普通空载完成。
        if (confirmedHold != HandRelease::Hold::None &&
            (safetyLatched || positionUnreferenced ||
             (drive != HandRelease::Drive::Finished && drive != HandRelease::Drive::Stall)))
            confirmedHold = HandRelease::Hold::Lost;
    }
    void ConfirmClosingContact()
    {
        currentClosing = true;
        confirmedHold = HandRelease::Hold::CurrentClosed;
    }
    void ClearClosingContact()
    {
        currentClosing = false;
        confirmedHold = HandRelease::Hold::None;
    }

    //
    // 校准：用电流模式顶到机械限位，再读编码器 → 不依赖任何旧的 OpenedAngle/ClosedAngle 值，
    // 即使 EEPROM 零点和主控 OpenedAngle/ClosedAngle 都被污染过也能恢复。
    //
    // 流程：先开 → 再合（合处归零，ClosedAngle = 0）→ 再开（读 OpenedAngle 数值）
    // 这样输出 ClosedAngle = 0、OpenedAngle = 行程数值，视觉上"先开再合"（第三步只是量值）。
    void HandCalibration()
    {
        if (is_cali == 1)
            return;
        is_cali = 1;

        // ---- Step 1: 张开到限位（不归零，仅为视觉上的"先开"）----
        SetAngleWithCurrentLimit(-1);   // -1 = 张开（与 !HD_O 一致）
        HAL_Delay(1500);

        // ---- Step 2: 闭合到限位 ----
        SetAngleWithCurrentLimit(+1);   // +1 = 闭合（与 !HD_C 一致）
        HAL_Delay(1500);

        // ---- Step 3: 在闭合限位处归零 → 闭合位置就是 0 ----
        ApplyPositionAsHome();
        HAL_Delay(150);                 // 等 EEPROM commit + slave 主循环刷新

        UpdateAngle();
        HAL_Delay(100);
        ClosedAngle = angle;            // 闭合 ≈ 0（刚归零）

        // ---- Step 4: 再次张开到限位，读取相对零点的数值 ----
        SetAngleWithCurrentLimit(-1);
        HAL_Delay(1500);

        UpdateAngle();
        HAL_Delay(100);
        OpenedAngle = angle;            // 张开位置（相对闭合零点，可能为负，看安装方向）

        // ---- Step 5: 末尾合一下，让手爪停在闭合位置（用户期望的静止状态）----
        SetAngleWithCurrentLimit(+1);
        HAL_Delay(1500);

        // ---- Step 6: 释放电流，避免持续夹紧产热 ----
        SetCurrentSetPoint(0);
        HAL_Delay(50);
        SetEnable(false);

        // 校准结束时手爪物理位于闭合位置，标志同步以避免下次 #GETJPOS 误报为张开
        lastCloseRequested = true;

        is_cali = 0;
    }

    // 状态查询：使用独立标志，避免被 UpdateAngleCallback 改写的 state 字段干扰
    bool isEnabled() const {
        return enabledFlag;
    }

    // 三态手爪状态（与 ASCII 协议 H 字段一致）
    enum HandState { HS_CLOSED = 0, HS_OPEN = 1, HS_GRIPPED = 2 };

    // 综合判别手爪当前状态。决策树（按优先级从高到低）：
    //   1. 失能：相信最后一次命令的方向语义（电机不作用力，isStalled 可能是 sticky 残留）
    //   2. 堵转 + 关爪命令：偏离闭合零点 epsilon 以上 → 中段堵转 = 夹住物体 (HS_GRIPPED)
    //                       否则 → 已撞合拢端机械限位 (HS_CLOSED)
    //   3. 堵转 + 张爪命令：撞张开端 (HS_OPEN)
    //   4. 未堵转：以最后一次命令的方向语义为准
    HandState GetState(float epsilon = 5.0f) const {
        if (!enabledFlag)
            return lastCloseRequested ? HS_CLOSED : HS_OPEN;

        if (isStalled && currentClosing) {
            // 堵转点距离闭合零点的距离（与符号无关，适配任意安装方向）
            float dist = angle - ClosedAngle;
            if (dist < 0) dist = -dist;
            return (dist > epsilon) ? HS_GRIPPED : HS_CLOSED;
        }
        if (isStalled && !lastCloseRequested)
            return HS_OPEN;

        return lastCloseRequested ? HS_CLOSED : HS_OPEN;
    }

private:
    bool is_cali = 0;
    // 关度命令与电流夹持分开，位置模式堵转不能判为夹住物体。
    volatile bool currentClosing = false;
    volatile bool lastCloseRequested = true;
};




class DummyRobot
{
public:
    explicit DummyRobot(CAN_HandleTypeDef* _hcan);
    ~DummyRobot();


    enum CommandMode
    {
        COMMAND_TARGET_POINT_SEQUENTIAL = 1,
        COMMAND_TARGET_POINT_INTERRUPTABLE,
        COMMAND_CONTINUES_TRAJECTORY,
        COMMAND_MOTOR_TUNING
    };

    enum RobotState
    {
        STATE_NORMAL = 0,        // 正常运行
        STATE_EMERGENCY_STOP,    // 急停（全轴同步机械停止，保持使能，保留队列）
        STATE_PAUSED,            // 暂停（当前指令完成后等待，保持使能，保留队列）
        STATE_TEACHING           // 拖动失能，编辑保持使能
    };

    volatile RobotState robotState = STATE_NORMAL;


    class TuningHelper
    {
    public:
        explicit TuningHelper(DummyRobot* _context) : context(_context)
        {
        }

        void SetTuningFlag(uint8_t _flag);
        void Tick(uint32_t _timeMillis);
        void SetFreqAndAmp(float _freq, float _amp);


        // Communication protocol definitions
        auto MakeProtocolDefinitions()
        {
            return make_protocol_member_list(
                make_protocol_function("set_tuning_freq_amp", *this,
                                       &TuningHelper::SetFreqAndAmp, "freq", "amp"),
                make_protocol_function("set_tuning_flag", *this,
                                       &TuningHelper::SetTuningFlag, "flag")
            );
        }


    private:
        DummyRobot* context;
        float time = 0;
        uint8_t tuningFlag = 0;
        float frequency = 1;
        float amplitude = 1;
    };
    TuningHelper tuningHelper = TuningHelper(this);


    // This is the pose when power on.
    const DOF6Kinematic::Joint6D_t REST_POSE = {0, -75, 180, 0, 0, 0};
//    const float DEFAULT_JOINT_SPEED = 30;  // degree/s
    const float DEFAULT_JOINT_SPEED = 45;  // degree/s

    const DOF6Kinematic::Joint6D_t DEFAULT_JOINT_ACCELERATION_BASES = {150, 100, 100, 200, 200, 100};
//    const float DEFAULT_JOINT_ACCELERATION_LOW = 30;    // 0~100
//    const float DEFAULT_JOINT_ACCELERATION_LOW = 15;    // 0~100
    float DEFAULT_JOINT_ACCELERATION_LOW = 10;    // 0~100
    const float DEFAULT_JOINT_ACCELERATION_HIGH = 65;  // 0~100
    const CommandMode DEFAULT_COMMAND_MODE = COMMAND_TARGET_POINT_INTERRUPTABLE;


    DOF6Kinematic::Joint6D_t currentJoints = REST_POSE;
    DOF6Kinematic::Joint6D_t targetJoints = REST_POSE;
    DOF6Kinematic::Joint6D_t initPose = REST_POSE;

    // 急停时保存被中断的内联运动目标（如 !HOME / !RESET），供 RESUME 续跑
    DOF6Kinematic::Joint6D_t pendingResumeTarget = REST_POSE;
    float pendingResumeSpeed = 0;            // 内联运动（HOME/REST）被中断时的速度，供 RESUME 续跑 MoveJ
    float stoppedJointSpeed = 0;             // 急停/暂停时刻冻结的 jointSpeed，RESUME 后还原
    volatile bool hasPendingResumeTarget = false;
    DOF6Kinematic::Pose6D_t currentPose6D = {};
    volatile uint8_t jointsStateFlag = 0b00000000;
    CommandMode commandMode = DEFAULT_COMMAND_MODE;
    CtrlStepMotor* motorJ[8] = {nullptr};
//    CtrlStepMotor* hand2 = {nullptr};
    StepHand* hand2 = {nullptr};

    // CAN 健康可观测性 (T10)
    volatile uint32_t canDroppedFrames = 0;   // id==0 或 id>7 的丢弃帧计数
    volatile uint32_t canRxTotal = 0;         // 总接收帧计数


    void Init();
    bool MoveJ(float _j1, float _j2, float _j3, float _j4, float _j5, float _j6);
    bool MoveL(float _x, float _y, float _z, float _a, float _b, float _c);
    bool MoveJoints(DOF6Kinematic::Joint6D_t _joints);
    void SetJointSpeed(float _speed);
    void SetJointAcceleration(float _acc);
    void UpdateJointAngles();
    void UpdateJointAnglesCallback();
    void UpdateJointPose6D();
    void Reboot();
    void RebootRef();
    bool SetEnable(bool _enable);
    RgbMemory::Result SetRGBEnable(bool enabled);
    bool GetRGBEnabled();
    void SetRGBMode(uint32_t mode);
    uint32_t GetRGBMode();
    void LoadRGBModeFromEEPROM();
    void SaveRGBModeToEEPROM();
    void LoadHandCalibrationFromEEPROM();
    // 自动模式子状态驱动
    void SetRGBAutoSubState(uint8_t subState);
    void NotifyWorkStart();
    void NotifyWorkDone();
    void AutoModeIdleTick(uint32_t deltaMs);
    // ---- 在线检测 ----
    bool CheckNodeOnline(uint8_t node);          // 单节点检测（阻塞等回调）
    bool CheckAllNodesOnline();                   // 全部节点检测
    void OnlineCheckTick(uint32_t deltaMs);       // 定时检查 tick（5 分钟）
    bool AllNodesVerified() const { return allNodesOnline; }
    bool CalibrateHomeOffset();
    bool CalibrateHand();
    bool Homing();
    bool Resting();
    // !START：使能机械臂 + 使能手爪 + 回零点姿态（REST_POSE）。会重置 isHomed=false。
    bool Startup();
    // !CLOSE：先回零点姿态 → 闭合手爪 → 然后失能机械臂+手爪。会重置 isHomed=false。
    bool Shutdown();
    bool Disable();
    // 维护命令在当前位置结束时使用，允许不移动到 REST 直接恢复失能。
    bool DisableForMaintenance();
    bool AtRestPose(uint32_t maxAgeMs = 250) const;
    bool EnterTeach(bool edit = false);
    bool ExitTeach(bool edit = false);
    bool SyncDragPose(uint32_t epoch);
    const char* TeachModeName() const {
        return !teachMode ? "OFF" : teachMode == TEACH_EDIT ? "EDIT" : "DRAG";
    }
    bool AllowsTeachCommand(const char* command) const;
    bool IsEditMode() const { return robotState == STATE_TEACHING && teachMode == TEACH_EDIT; }
    bool EditInterrupted() const { return (teachMode == TEACH_EDIT || groupActive) && editEpoch != stopEpoch; }
    int HandFeedback() const;
    const char* ReadHandFeedback(char (&out)[16], float* opening = nullptr, float* raw = nullptr) const;
    // 保留驱动原始堵转位，同时标记已确认的末端或夹持堵转。
    bool IsExpectedHandStall() const;
    void RecordedAction(char* text, size_t capacity, float percent, int actual) const;
    bool GroupReady(int action, int amount);
    bool RunGroupHand(int action, int amount);
    bool HasHandReference() const { return handReferenced && !hand2->positionUnreferenced; }
    bool SetHandEnable(bool enabled);
    bool EnsureHomed();
    bool WaitReady();
    bool RunPose(const DOF6Kinematic::Joint6D_t& pose, float speed);
    // ensureHomed=false 仅用于 CLOSE 回零后的手爪收拢，避免再次触发工作姿态 HOME。
    bool RunHand(const char* command, bool ensureHomed = true, bool reportClosing = false);
    bool TaskActive() const { return taskActive; }
    const char* StateName() const;
    struct MotionFault {
        const char* reason = "none";
        uint32_t node = 0;
        uint32_t feedbackAge = 0;
        float error = 0;
        uint32_t finished = 0;
        uint32_t stalled = 0;
    } motionFault;
    volatile uint32_t handHoldAttempts = 0;
    volatile uint32_t handHoldLastState = 0;
    volatile uint32_t handHoldLastEpoch = 0;
    volatile int32_t handHoldLastResult = 0;
    bool TryMotionFault(const char* reason, uint8_t node, float error, uint32_t epoch);
    void PollJointAngle();
    // 空闲保持监视：使能且空闲时，关节持续不报 finished 说明子板已停机，触发急停并记录故障。
    void MonitorIdleHolding();
    // 子板 CAN 安全看门狗锁存监视：整机使能时任一节点（含已使能的手爪）报告锁存即急停。
    void MonitorSafetyLatch();
    // 急停/暂停恢复时置位：之后 500 ms 内发现锁存的节点直接失能再使能清除，不再报故障。
    volatile uint32_t latchClearUntil = 0;
    void RequestEmergencyStop();
    void RequestEmergencyStopFromISR();
    void ApplyEmergencyBrake();
    bool CanTransmit(uint8_t command, const uint8_t* data, bool emergencyHold = false) const;
    volatile uint32_t stopEpoch = 0;
    PendingActions pendingActions;
    volatile bool taskActive = false;
    // 运动中的暂停先登记，当前指令完成后再切换到 PAUSED。
    volatile bool pauseRequested = false;
    volatile uint32_t scheduledActions = 0;
    volatile bool maintenanceActive = false;
    // 联合标定期间由标定流程独占安全锁存处理，避免后台监视器抢先升级为急停。
    volatile bool calibrationActive = false;
    // 手爪动作的 RGB 联动 hook。open=true → 工作状态(绿)，false → 完成状态(青，5s回待机)。
    void OnHandActionRGBHook(bool _open);
    bool IsMoving();
    bool IsEnabled();
    bool IsTeaching() const { return teachMode; }
    bool IsHandCalibrationValid() const { return handCalibrationValid; }
    void InvalidateHandCalibration();
    bool IsHomed() const { return isHomed; }
    bool IsPausePending() const { return pauseRequested; }
    void InvalidateHome() { isHomed = false; }
    float GetJointSpeed() const { return jointSpeed; }
    void SetCommandMode(uint32_t _mode);
    const char* ModeName() const;
    float SpeedRatio() const { return jointSpeedRatio; }
    void ApplyModeAcceleration();

    // ---- 异步系统命令（解决阻塞命令占用 UART 线程导致 STOP 无法抢占的问题）----
    enum SysCmd : uint8_t {
        SYSCMD_NONE = 0,
        SYSCMD_STARTUP,     // !START
        SYSCMD_HOME,        // !HOME
        SYSCMD_RESET,       // !RESET
        SYSCMD_SHUTDOWN,    // !CLOSE
    };
    struct SysCmdMsg {
        SysCmd cmd;
        uint8_t channelType;  // StreamSink::CHANNEL_TYPE_xxx
    };
    void InitSysCmdThread();
    bool PostSysCmd(SysCmd cmd, uint8_t channelType);


    // Communication protocol definitions
    auto MakeProtocolDefinitions()
    {
        return make_protocol_member_list(
            make_protocol_object("joint_1", motorJ[1]->MakeProtocolDefinitions()),
            make_protocol_object("joint_2", motorJ[2]->MakeProtocolDefinitions()),
            make_protocol_object("joint_3", motorJ[3]->MakeProtocolDefinitions()),
            make_protocol_object("joint_4", motorJ[4]->MakeProtocolDefinitions()),
            make_protocol_object("joint_5", motorJ[5]->MakeProtocolDefinitions()),
            make_protocol_object("joint_6", motorJ[6]->MakeProtocolDefinitions()),
            make_protocol_object("joint_all", motorJ[ALL]->MakeProtocolDefinitions()),
            make_protocol_function("get_rgb_mode", *this, &DummyRobot::GetRGBMode)
        );
    }


    class CommandHandler
    {
    public:
        explicit CommandHandler(DummyRobot* _context) : context(_context)
        {
            commandFifo = osMessageQueueNew(16, sizeof(CommandMessage), nullptr);
        }

        bool IsReady() const { return commandFifo != nullptr; }

        uint32_t Push(const char* command, uint8_t channel = 0, uint32_t request = 0);
        bool Pop(char* buffer, size_t capacity, uint32_t timeout);
        uint32_t ParseCommand(const char* command);
        // 兼容离线回归测试；固件主线程使用固定缓冲区接口。
        std::string Pop(uint32_t timeout);
        uint32_t ParseCommand(const std::string& command);
        uint32_t GetSpace();
        void ClearFifo();
        void EmergencyStop();
        bool Pause();   // true=成功进入 PAUSED；false=当前状态不允许
        void Resume();


    private:
        DummyRobot* context;
        osMessageQueueId_t commandFifo;
        struct CommandMessage {
            char text[128];
            uint8_t channel;
            uint32_t request;
            uint32_t faultEpoch;
        };
        uint32_t activeFaultEpoch = 0;
        uint8_t activeChannel = 0;
        uint32_t activeRequest = 0;
        volatile bool teachPending = false;
        volatile uint32_t teachEpoch = 0;
    };
    CommandHandler commandHandler = CommandHandler(this);


private:
    CAN_HandleTypeDef* hcan;
    uint8_t feedbackNode = 1;
    // 各关节在空闲状态下开始不报 finished 的时刻，0 表示当前正常。
    uint32_t idleNotHoldingSince[6] = {};
    void MarkNodesEnabled(uint8_t first, uint8_t last);
    bool StoreHandCalibration();
    bool ReReferenceHandAtOpenLimit();
    bool WaitNodeSafetyLatchClear(uint8_t node, uint32_t timeoutMs = 250,
                                  bool requirePostEnableSamples = false);
    bool WaitNodesSafetyLatchClear(uint8_t first, uint8_t last, uint32_t timeoutMs,
                                   bool requirePostEnableSamples);
    bool PrepareArmForCalibration();
    bool PrepareHandForCalibration();
    // 手爪标定期间整机失能、只使能手爪；动作判定改为检查手爪使能。
    volatile bool handCalibrationActive = false;
    // 本次 REF 上电后手爪已在张开限位定位过；HD_POS 需要该条件。
    bool handReferenced = false;
    bool MotionReady();
    uint8_t motionSendNode = 1;
    float jointSpeed = DEFAULT_JOINT_SPEED;
    float jointSpeedRatio = 1;
//    DOF6Kinematic::Joint6D_t dynamicJointSpeeds = {1, 1, 1, 1, 1, 1};
    DOF6Kinematic::Joint6D_t dynamicJointSpeeds = {0.5, 0.3, 0.2, 1, 1, 1};
    DOF6Kinematic* dof6Solver;
    volatile bool isEnabled = false;
    volatile bool disableAuthorized = false;
    volatile bool handDisableAuthorized = false;
    uint32_t handReleaseSequence = 0;
    uint32_t handReleaseEpoch = 0;
    bool handReleasePending = false;
    volatile bool enableTransitionActive = false;
    enum TeachMode { TEACH_OFF, TEACH_DRAG, TEACH_EDIT };
    volatile TeachMode teachMode = TEACH_OFF;
    volatile uint32_t editEpoch = 0;
    volatile bool groupActive = false;
    volatile int lastGroupAction = -1;
    volatile int lastGroupAmount = -1;
    volatile bool restoreEnablePending = false;
    volatile bool armMotionActive = false;
    volatile bool emergencyHoldActive = false;
    volatile uint32_t emergencyBrakeEpoch = 0xffffffffu;
    DOF6Kinematic::Joint6D_t emergencyHoldPose = REST_POSE;
    void CaptureEmergencyHoldPose();
    bool SaveNodeOffset(uint8_t node);
    // 是否已执行过 !HOME 校位。!START / SetEnable(false) 会复位为 false。
    // 运动和手爪命令在未 HOME 时先静默归位。
    volatile bool isHomed = false;
    volatile bool isRGBEnabled = true;
    bool handCalibrationValid = false;
    uint32_t rgbMode = 11;          // 默认自动模式
    uint32_t autoIdleTickMs = 0;     // 空闲计时（ms），5秒无指令回待机
    static constexpr uint32_t AUTO_IDLE_THRESHOLD_MS = 5000;
    // ---- 在线检测 ----
    bool allNodesOnline = false;              // 所有节点在线标志
    uint32_t onlineCheckAccumMs = 0;          // 定时检查累计
    static constexpr uint32_t ONLINE_CHECK_INTERVAL_MS = 5 * 60 * 1000; // 5 分钟
};


#endif //REF_STM32F4_FW_DUMMY_ROBOT_H
