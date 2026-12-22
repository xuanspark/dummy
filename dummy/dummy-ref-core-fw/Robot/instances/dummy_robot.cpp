#include "communication.hpp"
#include "dummy_robot.h"
#include "teach_commands.hpp"
#include "group_action.hpp"
#include "hand_position.hpp"
#include "joint_hand.hpp"
#include "eeprom_interface.h"
#include "fixed_format.hpp"
#include "motion_parser.hpp"
#include <cmath>
#include <cstdio>
#include <cstring>

extern RGB rgb;
static EEPROMClass eeprom;
static osThreadId_t emergencyTask;

namespace {
struct HandCalibrationRecord {
    uint32_t magic;
    float closed;
    float opened;
    uint32_t checksum;
};

constexpr uint32_t HAND_CALIBRATION_MAGIC = 0x48414e44u;

uint32_t HandCalibrationChecksum(const HandCalibrationRecord& record)
{
    const auto* bytes = reinterpret_cast<const uint8_t*>(&record);
    uint32_t value = 2166136261u;
    for (size_t i = 0; i < sizeof(record) - sizeof(record.checksum); ++i)
        value = (value ^ bytes[i]) * 16777619u;
    return value;
}
}

static StreamSink& Output(uint8_t channel)
{
    if (channel == StreamSink::CHANNEL_TYPE_USB) return *usbStreamOutputPtr;
    if (channel == StreamSink::CHANNEL_TYPE_UART5) return *uart5StreamOutputPtr;
    return *uart4StreamOutputPtr;
}

DummyRobot::DummyRobot(CAN_HandleTypeDef* bus) : hcan(bus)
{
    motorJ[0] = new CtrlStepMotor(bus, 0, false, 1, -180, 180);
    motorJ[1] = new CtrlStepMotor(bus, 1, false, 50, -170, 170);
    motorJ[2] = new CtrlStepMotor(bus, 2, true, 50, -75, 90);
    motorJ[3] = new CtrlStepMotor(bus, 3, true, 50, 35, 180);
    motorJ[4] = new CtrlStepMotor(bus, 4, true, 50, -180, 180);
    motorJ[5] = new CtrlStepMotor(bus, 5, true, 50, -100, 100);
    motorJ[6] = new CtrlStepMotor(bus, 6, true, 30, -180, 180);
    motorJ[7] = hand2 = new StepHand(bus, 7);
    dof6Solver = new DOF6Kinematic(0.134f, 0.035f, 0.146f, 0.117f, 0.052f, 0.0625f);
}
DummyRobot::~DummyRobot()
{
    for (int n = 0; n <= 6; ++n) delete motorJ[n];
    delete hand2;
    delete dof6Solver;
}
void DummyRobot::Init()
{
    if (!commandHandler.IsReady())
    {
        HandleRuntimeInitFailure();
    }
    SetCommandMode(DEFAULT_COMMAND_MODE);
    SetJointSpeed(DEFAULT_JOINT_SPEED);
    LoadHandCalibrationFromEEPROM();
}
const char* DummyRobot::StateName() const
{
    if (pauseRequested && robotState == STATE_NORMAL) return "PAUSE_PENDING";
    switch (robotState) {
        case STATE_EMERGENCY_STOP: return "EMERGENCY_STOP";
        case STATE_PAUSED: return "PAUSED";
        case STATE_TEACHING: return "TEACHING";
        default: return "NORMAL";
    }
}

// 中断只锁存状态并唤醒最高优先级任务，不在中断内等待 CAN 或打印。
void DummyRobot::CaptureEmergencyHoldPose()
{
    lastGroupAction = -1;
    hand2->ClearClosingContact();
    for (int n = 1; n <= 6; ++n) {
        emergencyHoldPose.a[n - 1] = motorJ[n]->angle;
    }
}
void DummyRobot::RequestEmergencyStopFromISR()
{
    pauseRequested = false;
    if (robotState != STATE_EMERGENCY_STOP) {
        restoreEnablePending = enableTransitionActive;
        CaptureEmergencyHoldPose();
        ++stopEpoch;
        emergencyHoldActive = true;
        emergencyBrakeEpoch = 0xffffffffu;
        robotState = STATE_EMERGENCY_STOP;
    }
}
void DummyRobot::RequestEmergencyStop()
{
    uint32_t mask = __get_PRIMASK();
    __disable_irq();
    pauseRequested = false;
    if (robotState != STATE_EMERGENCY_STOP) {
        restoreEnablePending = enableTransitionActive;
        CaptureEmergencyHoldPose();
        ++stopEpoch;
        emergencyHoldActive = true;
        emergencyBrakeEpoch = 0xffffffffu;
        robotState = STATE_EMERGENCY_STOP;
    }
    __set_PRIMASK(mask);
    if (emergencyTask) osThreadFlagsSet(emergencyTask, 1);
}
void DummyRobot::ApplyEmergencyBrake()
{
    if (robotState != STATE_EMERGENCY_STOP) return;
    if (restoreEnablePending && motorJ[ALL]->SetEnable(true)) {
        MarkNodesEnabled(1, 6);
        isEnabled = true;
        if (motorJ[7]->isOnline) {
            motorJ[7]->enableTick = HAL_GetTick();
            hand2->enabledFlag = true;
        } else {
            hand2->enabledFlag = false;
        }
        hand2->ClearClosingContact();
        restoreEnablePending = false;
    }
    // 未启动或已正常关闭时不切换电机模式，避免零速度报文把失能电机重新唤醒。
    // 手爪标定期间只有手爪使能：只让手爪速度归零。
    if (!isEnabled) {
        if (handCalibrationActive && hand2->isEnabled()) hand2->SetVelocitySetPoint(0);
        return;
    }
    // 广播速度零覆盖关节和手爪；保持原有使能，不改写待恢复目标。
    motorJ[ALL]->SetVelocitySetPoint(0);
    if (emergencyBrakeEpoch == stopEpoch) return;
    for (int n = 1; n <= 6; ++n) {
        const float hold = emergencyHoldPose.a[n - 1];
        if (std::isfinite(hold)) motorJ[n]->SetAngleWithVelocityLimit(hold, 1.0f, true);
    }
    emergencyBrakeEpoch = stopEpoch;
}
bool DummyRobot::CanTransmit(uint8_t command, const uint8_t* data, bool emergencyHold) const
{
    if (emergencyHold)
        return command == 0x07 && robotState == STATE_EMERGENCY_STOP && emergencyHoldActive;
    if (command >= 0x20 && command <= 0x2e) return true;
    if (robotState == STATE_EMERGENCY_STOP) {
        if (command == 0x01 && restoreEnablePending) {
            uint32_t enabled = 0;
            std::memcpy(&enabled, data, sizeof(enabled));
            return enabled == 1;
        }
        float value = 1;
        std::memcpy(&value, data, sizeof(value));
        return command == 0x04 && value == 0;
    }
    if (EditInterrupted() && taskActive) return false;
    if (command == 0x01) {
        uint32_t enabled;
        std::memcpy(&enabled, data, sizeof(enabled));
        // 等待发送令牌时如果出现了新反馈，不能再按上一批样本授权单独失能。
        if (!enabled && handReleasePending &&
            (handReleaseEpoch != stopEpoch || handReleaseSequence != hand2->angleSequence ||
             HAL_GetTick() - hand2->lastAngleTick > 40))
            return false;
        const bool teachEnable = robotState == STATE_TEACHING && enabled != 0 && taskActive;
        return (robotState == STATE_NORMAL && (enabled != 0 || disableAuthorized || handDisableAuthorized)) ||
            teachEnable || (robotState == STATE_TEACHING && enabled == 0 && disableAuthorized);
    }
    // 暂停允许当前任务的内部动作自然完成；入口拒绝所有新业务。
    return robotState == STATE_NORMAL || taskActive;
}
static void EmergencyThread(void* argument)
{
    auto* robot = static_cast<DummyRobot*>(argument);
    for (;;) {
        osThreadFlagsWait(1, osFlagsWaitAny, osWaitForever);
        robot->ApplyEmergencyBrake();
    }
}
void DummyRobot::InitSysCmdThread()
{
    // 系统动作复用运动队列，仅保留一个独立的急停任务。
    const osThreadAttr_t attr = {
        .name = "EmergencyTask",
        .stack_size = 1024,
        .priority = osPriorityRealtime7,
    };
    emergencyTask = osThreadNew(EmergencyThread, this, &attr);
    if (!emergencyTask)
    {
        HandleRuntimeInitFailure();
    }
}
bool DummyRobot::PostSysCmd(SysCmd command, uint8_t channel)
{
    const char* names[] = {"", "!START", "!HOME", "!RESET", "!CLOSE"};
    return command >= SYSCMD_STARTUP && command <= SYSCMD_SHUTDOWN &&
           commandHandler.Push(names[command], channel) < 0xfb;
}
void DummyRobot::CommandHandler::EmergencyStop()
{
    context->RequestEmergencyStop();
    context->SetRGBAutoSubState(RGB::AUTO_ESTOP);
}
bool DummyRobot::CommandHandler::Pause()
{
    uint32_t mask = __get_PRIMASK();
    __disable_irq();
    bool accepted = !teachPending && context->robotState != STATE_EMERGENCY_STOP &&
        context->robotState != STATE_TEACHING;
    if (accepted) {
        if (context->robotState == STATE_PAUSED) {
            accepted = false;
        } else if (context->taskActive || context->armMotionActive) {
            // 当前动作必须完整结束，暂停状态位于两条指令之间。
            context->pauseRequested = true;
        } else {
            context->robotState = STATE_PAUSED;
        }
    }
    __set_PRIMASK(mask);
    if (accepted && context->robotState == STATE_PAUSED)
        context->SetRGBAutoSubState(RGB::AUTO_PAUSED);
    return accepted;
}
void DummyRobot::CommandHandler::Resume()
{
    uint32_t mask = __get_PRIMASK();
    __disable_irq();
    context->pauseRequested = false;
    context->robotState = context->teachMode ? STATE_TEACHING : STATE_NORMAL;
    context->latchClearUntil = HAL_GetTick() + 500;
    // 恢复即表示故障已处理：清空故障快照，#STATUS 不再显示上一次的故障。
    // 动作失败的回复在故障发生时已经发出，清空不会丢失失败原因。
    context->motionFault = {};
    context->emergencyHoldActive = false;
    context->emergencyBrakeEpoch = 0xffffffffu;
    __set_PRIMASK(mask);
    context->SetRGBAutoSubState(context->teachMode ? RGB::AUTO_TEACHING :
        (context->taskActive ? RGB::AUTO_WORKING : RGB::AUTO_STANDBY));
}

bool DummyRobot::WaitReady()
{
    if (groupActive && (EditInterrupted() || robotState == STATE_EMERGENCY_STOP)) return false;
    if (teachMode == TEACH_EDIT)
        return IsEditMode() && taskActive && !EditInterrupted() && IsEnabled() && isHomed;
    while (robotState == STATE_EMERGENCY_STOP || robotState == STATE_TEACHING ||
           (robotState == STATE_PAUSED && !taskActive)) osDelay(5);
    return IsEnabled();
}
bool DummyRobot::SetEnable(bool enabled)
{
    uint32_t mask = __get_PRIMASK();
    __disable_irq();
    const bool stateAllowsEnable = robotState == STATE_NORMAL ||
        (robotState == STATE_TEACHING && (enabled || disableAuthorized));
    if (!stateAllowsEnable || (!enabled && !disableAuthorized)) {
        __set_PRIMASK(mask);
        return false;
    }
    uint32_t epoch = stopEpoch;
    enableTransitionActive = true;
    __set_PRIMASK(mask);
    // 广播节点覆盖所有关节和手爪，避免两次使能发送之间被 STOP 抢占。
    bool sent = motorJ[ALL]->SetEnable(enabled);
    mask = __get_PRIMASK();
    __disable_irq();
    const bool stateStillAllowsEnable = robotState == STATE_NORMAL ||
        (robotState == STATE_TEACHING && (enabled || disableAuthorized));
    bool accepted = sent && epoch == stopEpoch && stateStillAllowsEnable;
    if (accepted) {
        if (enabled) {
            MarkNodesEnabled(1, 6);
            if (motorJ[7]->isOnline) {
                motorJ[7]->enableTick = HAL_GetTick();
                hand2->enabledFlag = true;
            } else {
                // J7 离线时只更新六轴使能状态，不能让离线手爪阻塞六轴运动。
                hand2->enabledFlag = false;
            }
        }
        isEnabled = enabled;
        hand2->ClearClosingContact();
        if (!enabled) {
            // 失能广播成功后同步清除 REF 内部的手爪使能标志，避免状态回读仍显示已使能。
            hand2->enabledFlag = false;
            isHomed = false;
            lastGroupAction = -1;
        }
    }
    enableTransitionActive = false;
    __set_PRIMASK(mask);
    return accepted;
}
bool DummyRobot::Disable()
{
    // 失能授权仅在实际回零完成后短暂打开，不能通过协议直接调用。
    if (robotState != STATE_NORMAL || armMotionActive) return false;
    for (int n = 1; n <= 6; ++n) {
        if (motorJ[n]->angleSequence == 0 || HAL_GetTick() - motorJ[n]->lastAngleTick > 250 ||
            !std::isfinite(currentJoints.a[n - 1]) ||
            std::fabs(currentJoints.a[n - 1] - REST_POSE.a[n - 1]) > 0.5f ||
            motorJ[n]->state != CtrlStepMotor::FINISH) return false;
    }
    // 急停中断不能插入“检查”和“失能”之间；总线层再次检查授权及状态。
    disableAuthorized = true;
    bool disabled = SetEnable(false);
    disableAuthorized = false;
    return disabled && !isEnabled;
}
bool DummyRobot::DisableForMaintenance()
{
    // 当前 !DISABLE 命令本身会占用一个 taskActive 和 scheduledActions 槽位，不能把它当成并发任务拒绝。
    if (robotState != STATE_NORMAL) {
        motionFault.reason = "disable_state";
        motionFault.node = 0;
        return false;
    }
    if (armMotionActive) {
        motionFault.reason = "disable_motion_active";
        motionFault.node = 0;
        return false;
    }
    if (scheduledActions > 1) {
        motionFault.reason = "disable_queue_not_empty";
        motionFault.node = 0;
        return false;
    }
    disableAuthorized = true;
    const bool disabled = SetEnable(false);
    disableAuthorized = false;
    if (!disabled || isEnabled) {
        motionFault.reason = "disable_send_failed";
        motionFault.node = 0;
        return false;
    }
    return true;
}
bool DummyRobot::AtRestPose(uint32_t maxAgeMs) const
{
    for (int n = 1; n <= 6; ++n) {
        const auto* motor = motorJ[n];
        const bool disabledStop = robotState == STATE_NORMAL && !isEnabled && !taskActive && !armMotionActive &&
            motor && motor->state == CtrlStepMotor::STOP;
        if (!motor || !std::isfinite(motor->angle) ||
            motor->angleSequence == 0 || HAL_GetTick() - motor->lastAngleTick > maxAgeMs ||
            !std::isfinite(currentJoints.a[n - 1]) ||
            std::fabs(currentJoints.a[n - 1] - REST_POSE.a[n - 1]) > 0.5f ||
            (motor->state != CtrlStepMotor::FINISH && !disabledStop))
            return false;
    }
    return true;
}

static const DOF6Kinematic::Joint6D_t teachHome(0, 0, 90, 0, 0, 0);

bool DummyRobot::AllowsTeachCommand(const char* command) const
{
    return robotState == STATE_TEACHING &&
        TeachCommands::allowed(command, teachMode == TEACH_EDIT, isEnabled, isHomed,
                               commandMode == COMMAND_MOTOR_TUNING);
}

bool DummyRobot::EnterTeach(bool edit)
{
    const auto initial = robotState;
    const auto epoch = stopEpoch;
    if (armMotionActive || scheduledActions != 1 || pauseRequested || commandMode == COMMAND_MOTOR_TUNING ||
        epoch != editEpoch) return false;
    if (initial == STATE_TEACHING) {
        if (teachMode == TEACH_DRAG) return edit ? ExitTeach(true) : !isEnabled;
        if (teachMode != TEACH_EDIT || !isEnabled) return false;
        if (edit) return true;
    } else if (initial != STATE_NORMAL || !isEnabled) {
        return false;
    }

    uint32_t before[7];
    for (int n = 1; n <= 7; ++n) before[n - 1] = motorJ[n]->angleSequence;
    UpdateJointAngles();
    const uint32_t handBefore = hand2->angleSequence;
    const bool handRequested = hand2->RequestAngle();
    osDelay(30);
    UpdateJointAnglesCallback();
    const uint32_t handWaitStart = HAL_GetTick();
    while (handRequested && hand2->angleSequence == handBefore && HAL_GetTick() - handWaitStart < 50)
        osDelay(1);

    for (int n = 1; n <= 6; ++n) {
        auto* motor = motorJ[n];
        if (motor->angleSequence == before[n - 1] || HAL_GetTick() - motor->lastAngleTick > 250 ||
            !std::isfinite(currentJoints.a[n - 1]) || motor->state != CtrlStepMotor::FINISH ||
            currentJoints.a[n - 1] < motor->angleLimitMin || currentJoints.a[n - 1] > motor->angleLimitMax) {
            motionFault.reason = "teach_feedback_not_ready";
            motionFault.node = static_cast<uint32_t>(n);
            return false;
        }
        if (fabsf(currentJoints.a[n - 1] - teachHome.a[n - 1]) > 0.5f) {
            motionFault.reason = "teach_home_required";
            motionFault.node = static_cast<uint32_t>(n);
            return false;
        }
    }
    if (!handRequested || hand2->angleSequence == handBefore || HAL_GetTick() - hand2->lastAngleTick > 250 ||
        !std::isfinite(hand2->angle) || hand2->state != CtrlStepMotor::FINISH) {
        motionFault.reason = "teach_hand_feedback_not_ready";
        motionFault.node = 7;
        return false;
    }

    if (robotState != initial || stopEpoch != epoch || pauseRequested) return false;
    // 已使能状态进入编辑只切换模式，不下发位置或回零指令。
    if (!edit) {
        disableAuthorized = true;
        const bool disabled = SetEnable(false);
        disableAuthorized = false;
        if (!disabled || isEnabled) {
            motionFault.reason = "teach_disable_failed";
            return false;
        }
    }
    uint32_t mask = __get_PRIMASK();
    __disable_irq();
    // 失能后必须登记拖动状态，不能因并发暂停留下普通模式下的失能机械臂。
    if (robotState != initial || stopEpoch != epoch || (edit && pauseRequested)) {
        // 广播已完成而急停恰好介入时，恢复仍须走拖动姿态同步，不能沿用旧编辑状态。
        if (!edit && !isEnabled && robotState == STATE_EMERGENCY_STOP) teachMode = TEACH_DRAG;
        __set_PRIMASK(mask);
        return false;
    }
    pauseRequested = false;
    teachMode = edit ? TEACH_EDIT : TEACH_DRAG;
    if (edit) {
        isHomed = true; // 进入前已核验六轴 HOME，禁止执行首点时再次自动回零。
        editEpoch = epoch;
    }
    robotState = STATE_TEACHING;
    __set_PRIMASK(mask);
    SetRGBAutoSubState(RGB::AUTO_TEACHING);
    return true;
}

bool DummyRobot::ExitTeach(bool edit)
{
    const auto epoch = stopEpoch;
    if (epoch != editEpoch || robotState != STATE_TEACHING || !teachMode || scheduledActions != 1 ||
        armMotionActive || pauseRequested || isEnabled != (teachMode == TEACH_EDIT))
        return false;

    if (teachMode == TEACH_DRAG && !SyncDragPose(epoch)) return false;
    uint32_t mask = __get_PRIMASK();
    __disable_irq();
    if (stopEpoch != epoch || robotState != STATE_TEACHING || !isEnabled) {
        __set_PRIMASK(mask);
        return false;
    }
    teachMode = edit ? TEACH_EDIT : TEACH_OFF;
    if (edit) editEpoch = epoch;
    robotState = edit ? STATE_TEACHING : STATE_NORMAL;
    __set_PRIMASK(mask);
    SetRGBAutoSubState(edit ? RGB::AUTO_TEACHING : RGB::AUTO_STANDBY);
    return true;
}

bool DummyRobot::SyncDragPose(uint32_t epoch)
{
    uint32_t before[7];
    for (int n = 1; n <= 7; ++n) before[n - 1] = motorJ[n]->angleSequence;
    UpdateJointAngles();
    const uint32_t handBefore = hand2->angleSequence;
    const bool handRequested = hand2->RequestAngle();
    osDelay(30);
    UpdateJointAnglesCallback();
    const uint32_t handWaitStart = HAL_GetTick();
    while (handRequested && hand2->angleSequence == handBefore && HAL_GetTick() - handWaitStart < 50)
        osDelay(1);
    for (int n = 1; n <= 6; ++n) {
        auto* motor = motorJ[n];
        if (motor->angleSequence == before[n - 1] || HAL_GetTick() - motor->lastAngleTick > 250 ||
            !std::isfinite(motor->angle) || !std::isfinite(currentJoints.a[n - 1]) ||
            currentJoints.a[n - 1] < motor->angleLimitMin ||
            currentJoints.a[n - 1] > motor->angleLimitMax) {
            motionFault.reason = "teach_position_invalid";
            motionFault.node = static_cast<uint32_t>(n);
            return false;
        }
    }
    if (!handRequested || hand2->angleSequence == handBefore || HAL_GetTick() - hand2->lastAngleTick > 250 ||
        !std::isfinite(hand2->angle)) {
        motionFault.reason = "teach_hand_position_invalid";
        motionFault.node = 7;
        return false;
    }

    if (stopEpoch != epoch || robotState != STATE_TEACHING || !SetEnable(true) ||
        stopEpoch != epoch || robotState != STATE_TEACHING) {
        motionFault.reason = "teach_enable_failed";
        return false;
    }
    bool synchronized = true;
    for (int n = 1; n <= 6; ++n)
        synchronized = motorJ[n]->SetAngleWithVelocityLimit(motorJ[n]->angle, 1.0f) && synchronized;
    hand2->ClearClosingContact();
    synchronized = hand2->SetAngleWithVelocityLimit(hand2->angle, 1.0f) && synchronized;
    if (!synchronized) {
        disableAuthorized = true;
        SetEnable(false);
        disableAuthorized = false;
        motionFault.reason = "teach_sync_failed";
        return false;
    }

    targetJoints = currentJoints;
    isHomed = true;
    return true;
}
bool DummyRobot::SetHandEnable(bool enabled)
{
    lastGroupAction = -1;
    const auto reject = [&](const char* reason, float error = 0) {
        const auto mask = __get_PRIMASK();
        __disable_irq();
        motionFault = {reason, 7, hand2->angleSequence ? HAL_GetTick() - hand2->lastAngleTick : UINT32_MAX,
                       error, hand2->state == CtrlStepMotor::FINISH, hand2->isStalled};
        __set_PRIMASK(mask);
        return false;
    };
    if (!motorJ[7]->isOnline) return reject("hand_offline");
    if (robotState != STATE_NORMAL || armMotionActive) return reject("hand_busy");
    if (!IsEnabled()) return reject("not_enabled");
    if (enabled) {
        if (hand2->isEnabled() && !hand2->safetyLatched) return true;
        // 子板安全看门狗锁存只能由失能指令清除，且 REF 不一定知道子板已锁存：总是先失能再使能。
        handDisableAuthorized = true;
        const bool cleared = hand2->CtrlStepMotor::SetEnable(false);
        handDisableAuthorized = false;
        if (!cleared) return reject("hand_disable_send_failed");
        const bool result = hand2->SetEnable(true);
        if (result) {
            hand2->enabledFlag = true;
            MarkNodesEnabled(7, 7);
            SetRGBAutoSubState(RGB::AUTO_WORKING);
        }
        if (!result) return reject("hand_enable_send_failed");
        return true;
    }
    if (!hand2->isEnabled()) return true;
    const auto epoch = stopEpoch;
    const auto hold = hand2->confirmedHold;
    HandRelease::Samples samples;
    while (samples.count < HandRelease::Samples::required) {
        if (samples.count) osDelay(20);
        if (stopEpoch != epoch || robotState != STATE_NORMAL) return reject("hand_interrupted");
        const auto before = hand2->angleSequence;
        const auto start = HAL_GetTick();
        if (!hand2->RequestAngle()) return reject("hand_query_send_failed");
        while (hand2->angleSequence == before && HAL_GetTick() - start < 40) osDelay(1);
        const auto mask = __get_PRIMASK();
        __disable_irq();
        const auto seq = hand2->angleSequence;
        const auto angle = hand2->angle;
        const auto drive = hand2->drive;
        const auto stalled = hand2->isStalled;
        const auto currentHold = hand2->confirmedHold;
        const bool latched = hand2->safetyLatched;
        const bool referenced = HasHandReference();
        const bool fresh = seq != before && HAL_GetTick() - start <= 40;
        __set_PRIMASK(mask);
        if (stopEpoch != epoch || robotState != STATE_NORMAL || !IsEnabled() || armMotionActive)
            return reject("hand_interrupted");
        if (!fresh) return reject("hand_feedback_timeout");
        if (latched) return reject("hand_safety_latched");
        if (!handCalibrationValid || !referenced) return reject("hand_reference_required");
        const float error = hold == HandRelease::Hold::None ? 0 :
            angle - (HandRelease::open(hold) ? hand2->OpenedAngle : hand2->ClosedAngle);
        if (const char* reason = samples.check(drive, currentHold, stalled, angle, error))
            return reject(reason, error);
        if (currentHold != hold) return reject("hand_hold_changed", error);
        handReleaseSequence = seq;
    }
    handReleaseEpoch = epoch;
    handReleasePending = true;
    handDisableAuthorized = true;
    const bool result = hand2->SetEnable(false);
    handDisableAuthorized = false;
    handReleasePending = false;
    if (!result && epoch != stopEpoch) return reject("hand_interrupted");
    if (!result && HAL_GetTick() - hand2->lastAngleTick > 40)
        return reject("hand_feedback_timeout");
    if (!result) return reject(handReleaseSequence == hand2->angleSequence ?
                               "hand_disable_send_failed" : "hand_feedback_changed");
    SetRGBAutoSubState(RGB::AUTO_STANDBY);
    return true;
}
bool DummyRobot::Startup()
{
    while (robotState != STATE_NORMAL) osDelay(5);
    bool armOnline = true;
    for (uint8_t n = 1; n <= 6; ++n)
        if (!CheckNodeOnline(n)) armOnline = false;
    if (!armOnline) return false;
    bool handOnline = CheckNodeOnline(7);
    while (robotState != STATE_NORMAL) osDelay(5);
    // 先发送失能清除子板 CAN 安全停机锁存，再重新使能进入运动状态。
    disableAuthorized = true;
    const bool safetyLatchCleared = SetEnable(false);
    disableAuthorized = false;
    if (!safetyLatchCleared) return false;
    bool enabled = SetEnable(true);
    while (robotState != STATE_NORMAL) osDelay(5);
    if (!enabled && !SetEnable(true)) return false;
    if (!handOnline) hand2->enabledFlag = false;
    isHomed = false;
    if (!Resting()) return false;
    // 启动初次探测可能早于 J7 子板恢复响应，回零后再探测一次并补足手爪使能。
    if (!handOnline || !motorJ[7]->isOnline) handOnline = CheckNodeOnline(7);
    if (handOnline && !hand2->isEnabled() && !SetHandEnable(true)) return false;
    // 只有显式 START 才建立缺失的手爪多圈参考；查询和上电初始化不驱动手爪。
    if (handOnline && !HasHandReference()) {
        if (!handCalibrationValid) {
            motionFault.reason = "hand_calibration_required";
            motionFault.node = 7;
            return false;
        }
        if (!RunHand("!HD_O", false)) return false;
        // 建参考后必须收回闭合端，避免 START 留在张开端。
        if (!RunHand("!HD_C", false)) return false;
        hand2->UpdateAngle();
        if (!std::isfinite(hand2->angle) ||
            std::fabs(hand2->angle - hand2->ClosedAngle) > 1.5f) {
            motionFault.reason = "hand_close_not_confirmed";
            motionFault.node = 7;
            return false;
        }
    }
    return true;
}
bool DummyRobot::Shutdown()
{
    if (!IsEnabled()) return false;
    for (;;) {
        uint32_t epoch = stopEpoch;
        if (!Resting()) return false;
        while (robotState != STATE_NORMAL) osDelay(5);
        // 回零完成后再闭合手爪；手爪失能时先恢复使能，确保 CLOSE 的安全收拢动作可执行。
        if (motorJ[7]->isOnline) {
            if (!hand2->isEnabled() && !SetHandEnable(true)) return false;
        }
        if (motorJ[7]->isOnline && !RunHand("!HD_C", false)) {
            // 手爪故障本身触发的急停不能重试，否则每次恢复后都会再次失败，CLOSE 永远无法结束。
            if (strcmp(motionFault.reason, "none") != 0) return false;
            if (epoch != stopEpoch || robotState != STATE_NORMAL) continue;
            return false;
        }
        while (robotState != STATE_NORMAL) osDelay(5);
        if (epoch != stopEpoch) continue;
        // 手爪动作可能超过机械臂反馈新鲜度窗口，失能前重新请求六个关节反馈。
        UpdateJointAngles();
        osDelay(30);
        if (Disable()) return true;
        if (epoch == stopEpoch && robotState == STATE_NORMAL) return false;
        // 回零结束与失能发送之间发生 STOP 时，恢复后重新校验回零再失能。
    }
}
bool DummyRobot::Homing()
{
    if (!IsEnabled()) return false;
    if (!RunPose(teachHome, 10)) return false;
    isHomed = true;
    return true;
}
bool DummyRobot::Resting()
{
    if (!IsEnabled()) return false;
    bool complete = RunPose(REST_POSE, 10);
    if (complete) isHomed = false;
    return complete;
}
bool DummyRobot::EnsureHomed()
{
    if (teachMode) return IsEditMode() && isHomed && IsEnabled() && !EditInterrupted();
    return IsEnabled() && (isHomed || Homing());
}

bool DummyRobot::MoveJ(float j1, float j2, float j3, float j4, float j5, float j6)
{
    if (commandMode == COMMAND_MOTOR_TUNING || !IsEnabled() || !std::isfinite(jointSpeed) || jointSpeed <= 0)
        return false;
    DOF6Kinematic::Joint6D_t target(j1, j2, j3, j4, j5, j6);
    float maximumTime = 0;
    const float modeSpeed = jointSpeed * jointSpeedRatio;
    for (int n = 1; n <= 6; ++n) {
        float value = target.a[n - 1];
        if (!std::isfinite(value) || value < motorJ[n]->angleLimitMin || value > motorJ[n]->angleLimitMax)
            return false;
        maximumTime = fmaxf(maximumTime, fabsf(value - currentJoints.a[n - 1]) * motorJ[n]->reduction / modeSpeed);
    }
    for (int n = 1; n <= 6; ++n) {
        float distance = fabsf(target.a[n - 1] - currentJoints.a[n - 1]);
        dynamicJointSpeeds.a[n - 1] = maximumTime > 0.0001f ?
            fmaxf(0.01f, distance * motorJ[n]->reduction / maximumTime * 0.1f * jointSpeedRatio) : 0.01f;
    }
    targetJoints = target;
    pendingResumeTarget = target;
    pendingResumeSpeed = jointSpeed;
    hasPendingResumeTarget = true;
    jointsStateFlag = 0;
    return true;
}
bool DummyRobot::MoveL(float x, float y, float z, float a, float b, float c)
{
    if (!std::isfinite(x) || !std::isfinite(y) || !std::isfinite(z) ||
        !std::isfinite(a) || !std::isfinite(b) || !std::isfinite(c)) return false;
    DOF6Kinematic::Pose6D_t pose(x, y, z, a, b, c);
    DOF6Kinematic::IKSolves_t solutions{};
    DOF6Kinematic::Joint6D_t last = currentJoints;
    dof6Solver->SolveIK(pose, last, solutions);
    float best = INFINITY;
    int selected = -1;
    for (int i = 0; i < 8; ++i) {
        float distance = 0;
        bool valid = true;
        for (int n = 1; n <= 6; ++n) {
            float value = solutions.config[i].a[n - 1];
            if (!std::isfinite(value) || value < motorJ[n]->angleLimitMin || value > motorJ[n]->angleLimitMax)
                valid = false;
            distance = fmaxf(distance, fabsf(value - currentJoints.a[n - 1]));
        }
        if (valid && distance < best) { best = distance; selected = i; }
    }
    if (selected < 0) return false;
    auto& target = solutions.config[selected];
    return MoveJ(target.a[0], target.a[1], target.a[2], target.a[3], target.a[4], target.a[5]);
}
bool DummyRobot::MoveJoints(DOF6Kinematic::Joint6D_t pose)
{
    if (!IsEnabled() || !armMotionActive || robotState == STATE_EMERGENCY_STOP || EditInterrupted()) return false;
    const uint8_t node = motionSendNode;
    if (robotState == STATE_EMERGENCY_STOP) return false;
    const bool sent = motorJ[node]->SetAngleWithVelocityLimit(
        pose.a[node - 1] - initPose.a[node - 1], dynamicJointSpeeds.a[node - 1]);
    if (!sent) {
        TryMotionFault("arm_command_send_failed", node,
                       pose.a[node - 1] - currentJoints.a[node - 1], stopEpoch);
        return false;
    }
    motionSendNode = node == 6 ? 1 : node + 1;
    return true;
}
bool DummyRobot::TryMotionFault(const char* reason, uint8_t node, float error, uint32_t epoch)
{
    uint32_t mask = __get_PRIMASK();
    __disable_irq();
    if (epoch != stopEpoch || robotState == STATE_EMERGENCY_STOP) {
        __set_PRIMASK(mask);
        return false;
    }
    auto* motor = motorJ[node];
    motionFault = {reason, node, motor->angleSequence ? HAL_GetTick() - motor->lastAngleTick : 0xffffffffu,
                   error, motor->state == CtrlStepMotor::FINISH, motor->isStalled};
    pendingActions.fault();
    RequestEmergencyStop();
    __set_PRIMASK(mask);
    SetRGBAutoSubState(RGB::AUTO_ESTOP);
    return true;
}

bool DummyRobot::RunPose(const DOF6Kinematic::Joint6D_t& pose, float speed)
{
    if (!WaitReady()) return false;
    const float previousSpeed = jointSpeed;
    uint32_t seenStop = stopEpoch;
    uint8_t targetStableSamples[6] = {};
    SetJointSpeed(speed);
    DOF6Kinematic::Joint6D_t activePose = pose;
    if (!MoveJ(pose.a[0], pose.a[1], pose.a[2], pose.a[3], pose.a[4], pose.a[5])) {
        jointSpeed = previousSpeed;
        return false;
    }
    armMotionActive = true;
    uint32_t activeTime = 0;
    float lastAngles[6] = {};
    uint32_t stagnantTime[6] = {};
    // 关节已在目标范围内却持续不报 finished 的累计时间，用于识别子板已停机、未在保持。
    uint32_t notHoldingTime[6] = {};
    for (int n = 1; n <= 6; ++n) lastAngles[n - 1] = currentJoints.a[n - 1];
    for (;;) {
        if (commandMode == COMMAND_TARGET_POINT_INTERRUPTABLE) {
            bool changed = false;
            for (int n = 0; n < 6; ++n) if (fabsf(targetJoints.a[n] - activePose.a[n]) > 0.001f) changed = true;
            if (changed) {
                activePose = targetJoints;
                activeTime = 0;
                for (int n = 1; n <= 6; ++n) targetStableSamples[n - 1] = 0;
                for (int n = 1; n <= 6; ++n) {
                    lastAngles[n - 1] = currentJoints.a[n - 1];
                    stagnantTime[n - 1] = 0;
                    notHoldingTime[n - 1] = 0;
                }
            }
        }
        if (EditInterrupted()) break;
        if (robotState == STATE_EMERGENCY_STOP || seenStop != stopEpoch) {
            if (teachMode == TEACH_EDIT || groupActive) break;
            while (robotState != STATE_NORMAL) osDelay(5);
            seenStop = stopEpoch;
            // 急停期间不计入动作超时；恢复后从零开始统计本次实际执行时间。
            activeTime = 0;
            SetJointSpeed(speed);
            if (!MoveJ(activePose.a[0], activePose.a[1], activePose.a[2], activePose.a[3], activePose.a[4], activePose.a[5])) break;
            for (int n = 1; n <= 6; ++n) targetStableSamples[n - 1] = 0;
            for (int n = 1; n <= 6; ++n) {
                lastAngles[n - 1] = currentJoints.a[n - 1];
                stagnantTime[n - 1] = 0;
                notHoldingTime[n - 1] = 0;
            }
        }
        if (!MoveJoints(targetJoints)) break;
        bool complete = true;
        uint8_t failedNode = 0;
        uint8_t notHoldingNode = 0;
        const char* failure = "arm_not_arrived";
        for (int n = 1; n <= 6; ++n) {
            auto* motor = motorJ[n];
            // 到位判定：反馈新鲜、误差在 0.5° 内、子板回报 finished 且未堵转。
            // 子板被停机后固定回报 finished=0，所以 finished 是判断关节是否仍在保持的唯一依据。
            const bool atTarget = fabsf(currentJoints.a[n - 1] - activePose.a[n - 1]) <= 0.5f;
            const bool fresh = HAL_GetTick() - motor->lastAngleTick <= 250;
            const bool holding = motor->state == CtrlStepMotor::FINISH;
            const bool moved = fresh && fabsf(currentJoints.a[n - 1] - lastAngles[n - 1]) >= 0.05f;
            // 已在目标范围内、位置不再变化却仍不报 finished，才计入未保持时间；
            // 低速收尾时位置仍在变化，不算未保持。
            if (fresh && atTarget && !holding && !motor->isStalled && !moved) {
                notHoldingTime[n - 1] += 10;
            } else {
                notHoldingTime[n - 1] = 0;
            }
            if (notHoldingNode == 0 && notHoldingTime[n - 1] >= 1500) notHoldingNode = n;
            if (moved) {
                lastAngles[n - 1] = currentJoints.a[n - 1];
                stagnantTime[n - 1] = 0;
            } else if (fresh && !atTarget) {
                stagnantTime[n - 1] += 10;
            } else if (atTarget) {
                stagnantTime[n - 1] = 0;
            }
            const bool notMoving = !atTarget && stagnantTime[n - 1] >= 1500;
            if (fresh && atTarget && holding && !motor->isStalled) {
                if (targetStableSamples[n - 1] < 3) ++targetStableSamples[n - 1];
            } else {
                targetStableSamples[n - 1] = 0;
            }
            const bool arrived = targetStableSamples[n - 1] >= 3;
            if (!arrived) {
                complete = false;
                if (failedNode == 0) {
                    failedNode = n;
                    failure = !fresh ? "arm_feedback_timeout" : (motor->isStalled ? "arm_stalled" :
                        (notMoving ? "arm_not_moving" : "arm_not_arrived"));
                }
            }
        }
        if (complete && seenStop == stopEpoch && robotState != STATE_EMERGENCY_STOP) {
            armMotionActive = false;
            hasPendingResumeTarget = false;
            jointSpeed = previousSpeed;
            return true;
        }
        // 未保持的关节优先上报，不必等到 60 秒动作超时。
        if (notHoldingNode != 0) {
            failedNode = notHoldingNode;
            failure = "arm_joint_not_holding";
        }
        const bool feedbackTimeout = failedNode != 0 && activeTime >= 500 &&
            HAL_GetTick() - motorJ[failedNode]->lastAngleTick > 500;
        if ((!IsEnabled() || activeTime >= 60000 || feedbackTimeout || notHoldingNode != 0) &&
            TryMotionFault(IsEnabled() ? failure : "arm_disabled", failedNode,
                           activePose.a[failedNode - 1] - currentJoints.a[failedNode - 1], seenStop)) break;
        osDelay(10);
        activeTime += 10;
    }
    armMotionActive = false;
    jointSpeed = previousSpeed;
    return false;
}

int DummyRobot::HandFeedback() const
{
    if (!handCalibrationValid || !HasHandReference() || hand2->safetyLatched ||
        HAL_GetTick() - hand2->lastAngleTick > 250) return -1;
    return GroupAction::feedback(hand2->angle, hand2->ClosedAngle, hand2->OpenedAngle,
                                 hand2->isEnabled() && hand2->isStalled,
                                 hand2->GetState() == StepHand::HS_GRIPPED);
}

bool DummyRobot::IsExpectedHandStall() const
{
    if (!motorJ[7]->isOnline || !hand2->isStalled || hand2->state != CtrlStepMotor::FINISH)
        return false;
    switch (hand2->confirmedHold) {
        case HandRelease::Hold::CurrentClosed:
        case HandRelease::Hold::CurrentOpen:
            // 电流夹持的堵转就是动作完成条件，底层仍保留原始 stalled 位。
            return true;
        case HandRelease::Hold::PositionClosed:
            return HandPosition::withinEndpoint(0, hand2->angle - hand2->ClosedAngle);
        case HandRelease::Hold::PositionOpen:
            return HandPosition::withinEndpoint(100, hand2->angle - hand2->OpenedAngle);
        default:
            return false;
    }
}

const char* DummyRobot::ReadHandFeedback(char (&out)[16], float* opening, float* raw) const
{
    // 在申请角度前取序号，避免漏掉快速应答；合并在途请求也必须等到新角度帧。
    std::strcpy(out, "HAND_VALID:0");
    if (raw) *raw = NAN;
    if (!motorJ[7]->isOnline) return "offline";
    const auto before = hand2->angleSequence;
    if (!hand2->RequestAngle()) return "send_failed";
    const auto start = HAL_GetTick();
    while (before == hand2->angleSequence && HAL_GetTick() - start < 40) osDelay(1);
    const auto mask = __get_PRIMASK();
    __disable_irq();
    const auto seq = hand2->angleSequence;
    const float angle = hand2->angle;
    const float closed = hand2->ClosedAngle, opened = hand2->OpenedAngle;
    const int state = hand2->GetState();
    const bool contact = hand2->isEnabled() && hand2->isStalled;
    const bool latched = hand2->safetyLatched;
    const bool calibrated = handCalibrationValid;
    const bool referenced = HasHandReference();
    const auto elapsed = HAL_GetTick() - start;
    __set_PRIMASK(mask);
    if (seq == before || elapsed > 40) return "timeout";
    if (raw) *raw = angle;
    if (latched) return "safety_latched";
    if (!calibrated) return "calibration_required";
    if (!referenced) return "reference_required";
    if (state == StepHand::HS_GRIPPED &&
        GroupAction::feedback(angle, closed, opened, contact, true) != 2) return "contact_invalid";
    if (!JointHand::format(out, state, angle, closed, opened, true)) return "angle_invalid";
    if (opening) *opening = fmaxf(0, fminf(100, (angle - closed) * 100 / (opened - closed)));
    return nullptr;
}

void DummyRobot::RecordedAction(char* text, size_t capacity, float percent, int actual) const
{
    const int previous = lastGroupAction;
    const int amount = lastGroupAmount;
    if (actual == 2)
        snprintf(text, capacity, "2");
    else if (previous == actual && amount >= 0 && fabsf(percent - GroupAction::opening(previous, amount)) <= 0.5f)
        snprintf(text, capacity, "%d:%d", previous, amount);
    else if (amount < 0 && GroupAction::matches(previous, actual) &&
             fabsf(percent - 100 * actual) <= 0.5f)
        snprintf(text, capacity, "%d", previous);
    else {
        const int rounded = static_cast<int>(percent + 0.5f);
        snprintf(text, capacity, "%d:%d", actual, actual == 0 ? 100 - rounded : rounded);
    }
}

bool DummyRobot::GroupReady(int action, int amount)
{
    if (!motorJ[7]->isOnline) {
        motionFault.reason = "hand_offline";
        motionFault.node = 7;
        return false;
    }
    const auto previous = hand2->angleSequence;
    hand2->UpdateAngle();
    for (int i = 0; i < 10 && previous == hand2->angleSequence; ++i) osDelay(2);
    if (!isHomed || !isEnabled || EditInterrupted() || !hand2->isEnabled() ||
        previous == hand2->angleSequence ||
        !(fabsf(hand2->OpenedAngle - hand2->ClosedAngle) > 10) ||
        hand2->safetyLatched || !handCalibrationValid ||
        !std::isfinite(hand2->angle) || HAL_GetTick() - hand2->lastAngleTick > 250 ||
        ((action != 1 || amount >= 0) && !HasHandReference())) {
        motionFault.reason = "group_not_ready";
        motionFault.node = 7;
        return false;
    }
    return true;
}

bool DummyRobot::RunGroupHand(int action, int amount)
{
    if (!GroupReady(action, amount)) return false;
    const int opening = GroupAction::opening(action, amount);
    const auto arrived = [&]() {
        if (amount < 0 && action == 1)
            return HandFeedback() == 1 && hand2->isStalled &&
                   HandPosition::inHoldRange(hand2->angle - hand2->OpenedAngle);
        if (amount < 0) return GroupAction::matches(action, HandFeedback());
        const float target = hand2->ClosedAngle + (hand2->OpenedAngle - hand2->ClosedAngle) * opening / 100;
        return HasHandReference() && HandPosition::within(opening, hand2->angle - target);
    };
    if (lastGroupAction == action && lastGroupAmount == amount &&
        (amount < 0 || hand2->state == CtrlStepMotor::FINISH) && arrived()) return true;
    char position[16];
    if (amount >= 0) snprintf(position, sizeof(position), "!HD_POS %d", opening);
    const char* cmd = amount >= 0 ? position : (action == 1 ? "!HD_O" : "!HD_C");
    if (!RunHand(cmd, false, action == 0) || EditInterrupted()) return false;
    if (!arrived()) {
        motionFault.reason = "hand_state_mismatch";
        motionFault.node = 7;
        return false;
    }
    lastGroupAmount = amount;
    lastGroupAction = action;
    return true;
}

bool DummyRobot::RunHand(const char* command, bool ensureHomed, bool reportClosing)
{
    lastGroupAction = -1;
    if (!motorJ[7]->isOnline || (ensureHomed && !EnsureHomed()) || !MotionReady() || !hand2->isEnabled()) return false;
    handHoldAttempts = 0;
    handHoldLastState = static_cast<uint32_t>(robotState);
    handHoldLastEpoch = stopEpoch;
    handHoldLastResult = 0;
    float percent = 0;
    const bool opening = strcmp(command, "!HD_O") == 0;
    const bool closing = strcmp(command, "!HD_C") == 0;
    const bool positionMode = strncmp(command, "!HD_POS ", 8) == 0;
    if (!opening && !closing && !positionMode) return false;
    if (positionMode && !handCalibrationValid) {
        motionFault.reason = "hand_calibration_required";
        motionFault.node = 7;
        return false;
    }
    // 手爪子板重启后尚未在张开限位重新定位，标定角度可能差整圈，需先执行一次 !HD_O。
    if (hand2->positionUnreferenced) handReferenced = false;
    if (positionMode && !handReferenced) {
        motionFault.reason = "hand_reference_required";
        motionFault.node = 7;
        return false;
    }
    if (positionMode && !MotionParser::ParsePercent(command + 8, percent)) return false;
    uint32_t seenStop = stopEpoch;
    uint32_t sequence = hand2->angleSequence;
    uint32_t activeTime = 0;
    bool send = true;
    uint32_t settlingTime = 0;
    HandPosition::Confirmation confirmation;
    bool openHold = false;
    uint32_t nearEndMs = 0;
    for (;;) {
        if (EditInterrupted()) return false;
        if (robotState == STATE_EMERGENCY_STOP || seenStop != stopEpoch) {
            if (teachMode == TEACH_EDIT || groupActive) return false;
            while (robotState != STATE_NORMAL) osDelay(5);
            seenStop = stopEpoch;
            // 急停期间不计入动作超时；恢复后从零开始统计本次实际执行时间。
            activeTime = 0;
            sequence = hand2->angleSequence;
            send = true;
        }
        if (send) {
            settlingTime = 0;
            confirmation.count = 0;
            nearEndMs = 0;
            openHold = false;
            hand2->ClearClosingContact();
            const bool sent = positionMode ? hand2->SetPercentToAngle(percent, reportClosing) :
                hand2->SetAngleWithCurrentLimit(opening ? -1 : 1);
            if (!sent) {
                TryMotionFault("hand_command_send_failed", 7, 0, seenStop);
                return false;
            }
            sequence = hand2->angleSequence;
            send = false;
        }
        hand2->UpdateAngle();
        osDelay(20);
        activeTime += 20;
        settlingTime += 20;
        // 等待期间可能收到 STOP 和 RESUME，必须先按新代次恢复，再判断旧动作超时。
        if (seenStop != stopEpoch || robotState == STATE_EMERGENCY_STOP) continue;
        const auto sample = hand2->angleSequence;
        const uint32_t age = HAL_GetTick() - hand2->lastAngleTick;
        const bool fresh = sample != sequence && age <= 250;
        if (settlingTime >= 260 && age > 250) {
            TryMotionFault("hand_feedback_timeout", 7, 0, seenStop);
            return false;
        }
        sequence = sample;
        const float target = openHold ? hand2->OpenedAngle :
            hand2->ClosedAngle + percent / 100 * (hand2->OpenedAngle - hand2->ClosedAngle);
        bool arrived = hand2->isStalled;
        // 开爪只能在开端点确认堵转，避免闭合端残留 stalled 被误判为开爪完成。
        // 标定期间除外：此时 OpenedAngle 还是旧值，真实张开位置必然对不上旧端点，
        // 若继续要求端点匹配，开爪动作会一直无法确认，10 秒超时报
        // hand_contact_not_reported。标定本来就不依赖旧端点，只按堵转确认。
        if (opening && !positionMode && !openHold && !handCalibrationActive &&
            !HandPosition::withinEndpoint(100, hand2->angle - hand2->OpenedAngle)) {
            arrived = false;
        }
        if (positionMode || openHold) {
            const float error = hand2->angle - target;
            const bool endpoint = openHold || !HandPosition::interior(percent);
            if (endpoint && (openHold || nearEndMs || (fresh && fabsf(error) <= 1))) nearEndMs += 20;
            if (hand2->safetyLatched || !HasHandReference()) {
                TryMotionFault("hand_reference_lost", 7, error, seenStop);
                return false;
            }
            // 张开限位低电流保持时接触属于预期；位置模式堵转仍按故障处理。
            if (endpoint && !HandPosition::withinEndpoint(percent, error) &&
                (nearEndMs >= 900 || (!openHold && fresh && hand2->isStalled && settlingTime >= 350))) {
                TryMotionFault("hand_endpoint_unstable", 7, error, seenStop);
                return false;
            }
            const bool finished = fresh && hand2->state == CtrlStepMotor::FINISH;
        arrived = openHold ? confirmation.updateOpenHold(error, finished, hand2->isStalled)
                           : endpoint ? confirmation.updateEndpoint(percent, error, finished)
                                      : confirmation.update(percent, error, finished);
        }
        // 电流模式的 FINISH 只表示电流爬升完成，不能当成机械动作已经结束。
        if (fresh && arrived && settlingTime >= 350 && seenStop == stopEpoch && robotState != STATE_EMERGENCY_STOP) {
            // 闭合已在目标电流，重复发送会清掉子板的接触标志。
            if (closing) {
                const auto mask = __get_PRIMASK();
                __disable_irq();
                const bool disabled = hand2->safetyLatched || !hand2->isEnabled();
                const bool confirmed = !disabled && seenStop == stopEpoch && robotState != STATE_EMERGENCY_STOP &&
                    hand2->isStalled && hand2->state == CtrlStepMotor::FINISH;
                if (confirmed) hand2->ConfirmClosingContact();
                __set_PRIMASK(mask);
                if (disabled) {
                    TryMotionFault("hand_disabled", 7, 0, seenStop);
                    return false;
                }
                if (confirmed) return true;
                if (activeTime >= 10000 && TryMotionFault("hand_contact_not_reported", 7, 0, seenStop))
                    return false;
                continue;
            }
            if (opening && !openHold) {
                if (handCalibrationValid && !ReReferenceHandAtOpenLimit()) {
                    TryMotionFault("hand_open_contact_mismatch", 7, hand2->angle - hand2->OpenedAngle, seenStop);
                    return false;
                }
                handReferenced = true;
                const auto sendOpenHold = [&]() {
                    // 角度查询完成回调与发送令牌释放存在短暂时序差，保持电流允许覆盖约200 ms的重试窗口。
                    constexpr uint8_t maxAttempts = 8;
                    handHoldAttempts = 0;
                    handHoldLastState = static_cast<uint32_t>(robotState);
                    handHoldLastEpoch = seenStop;
                    handHoldLastResult = 0;
                    for (uint8_t attempt = 0; attempt < maxAttempts; ++attempt) {
                        ++handHoldAttempts;
                        handHoldLastState = static_cast<uint32_t>(robotState);
                        handHoldLastEpoch = stopEpoch;
                        if (seenStop != stopEpoch || robotState == STATE_EMERGENCY_STOP) {
                            handHoldLastResult = -1;
                            motionFault.reason = "hand_interrupted";
                            motionFault.node = 7;
                            return false;
                        }
                        const bool sent = hand2->HoldWithCurrent(false);
                        handHoldLastResult = sent ? 1 : 0;
                        if (sent) {
                            if (seenStop == stopEpoch && robotState == STATE_NORMAL) return true;
                            motionFault.reason = "hand_interrupted";
                            motionFault.node = 7;
                            return false;
                        }
                        if (attempt + 1 < maxAttempts) osDelay(10);
                    }
                    return false;
                };
                if (handCalibrationActive || !handCalibrationValid) {
                    if (sendOpenHold()) return true;
                } else {
                    // 保持接触时不切换位置环，避免切换时卸力回弹。仍按实际角度确认。
                    const float contact = hand2->angle;
                    if (HasHandReference() &&
                        HandPosition::inHoldRange(contact - hand2->OpenedAngle) &&
                        sendOpenHold()) {
                        openHold = true;
                        nearEndMs = 0;
                        settlingTime = 0;
                        confirmation.count = 0;
                        sequence = hand2->angleSequence;
                        continue;
                    }
                }
                TryMotionFault("hand_hold_send_failed", 7, 0, seenStop);
                return false;
            }
            // 只在完成确认之后记录端点，不能把 0x07 的即时回包当成到位。
            const auto mask = __get_PRIMASK();
            __disable_irq();
            const bool interrupted = seenStop != stopEpoch || robotState == STATE_EMERGENCY_STOP;
            if (!interrupted && !hand2->safetyLatched && HasHandReference() &&
                hand2->drive == HandRelease::Drive::Finished) {
                if (openHold) hand2->confirmedHold = HandRelease::Hold::CurrentOpen;
                else if (percent == 0) hand2->confirmedHold = HandRelease::Hold::PositionClosed;
                else if (percent == 100) hand2->confirmedHold = HandRelease::Hold::PositionOpen;
            }
            __set_PRIMASK(mask);
            if (interrupted) continue;
            return true;
        }
        const bool enabledNow = handCalibrationActive ? hand2->isEnabled() : IsEnabled();
        if (activeTime >= 10000 || !enabledNow) {
            const char* reason = !enabledNow ? "hand_disabled" : !fresh ? "hand_feedback_timeout" :
                (positionMode || openHold) ? "hand_not_arrived" : "hand_contact_not_reported";
            if (TryMotionFault(reason, 7, (positionMode || openHold) ? target - hand2->angle : 0, seenStop)) return false;
        }
    }
}

uint32_t DummyRobot::CommandHandler::Push(const char* command, uint8_t channel, uint32_t request)
{
    if (!command) return 0xfb;
    const bool switching = TeachCommands::isSwitch(command);
    if (context->robotState == STATE_NORMAL && !strcmp(command, "!TEACH_OFF")) return 0xfe;
    if ((context->robotState != STATE_NORMAL &&
         !context->AllowsTeachCommand(command)) || context->pauseRequested) return 0xfe;
    const bool handZero = strcmp(command, "!HD_ZERO") == 0;
    const bool calibration = strcmp(command, "!CALIBRATION") == 0;
    const bool disable = strcmp(command, "!DISABLE") == 0;
    if (strcmp(command, "!START") != 0 && !context->IsTeaching() && !handZero && !calibration && !disable && !context->IsEnabled()) return 0xfd;
    const size_t length = strnlen(command, sizeof(CommandMessage::text));
    if (length == 0 || length >= sizeof(CommandMessage::text)) return 0xfb;
    CommandMessage message{};
    std::memcpy(message.text, command, length);
    message.channel = channel;
    message.request = request;
    // 浮点解析放在临界区外，避免阻塞 USB、CAN 与急停中断。
    float values[6] = {};
    float speed = context->GetJointSpeed();
    int action = -1, amount = -1;
    const bool isMotion = command[0] == '&' || command[0] == '@' || command[0] == '>';
    const bool parsedMotion = isMotion && MotionParser::Parse(command, values, speed, &action, &amount);
    const bool hasJointTarget = command[0] == '&' && parsedMotion;
    if (isMotion && !parsedMotion) return 0xfb;
    uint32_t mask = __get_PRIMASK();
    __disable_irq();
    const bool exclusive = switching || context->IsTeaching() || action >= 0;
    const bool close = !strcmp(command, "!CLOSE");
    if (context->pendingActions.blocked(context->IsEnabled(), close)) {
        __set_PRIMASK(mask);
        return 0xfc;
    }
    if (teachPending || (exclusive && (context->scheduledActions || context->taskActive || context->armMotionActive))) {
        __set_PRIMASK(mask);
        return 0xfc;
    }
    if (context->maintenanceActive ||
        (context->robotState != STATE_NORMAL &&
         !context->AllowsTeachCommand(command)) || context->pauseRequested) {
        bool busy = context->maintenanceActive;
        __set_PRIMASK(mask);
        return busy ? 0xfc : 0xfe;
    }
    // 模式 2 在当前动作执行期间直接替换目标，不再把过期目标排到队尾。
    if (context->commandMode == COMMAND_TARGET_POINT_INTERRUPTABLE && context->taskActive &&
        hasJointTarget && context->MoveJ(values[0], values[1], values[2], values[3], values[4], values[5])) {
        __set_PRIMASK(mask);
        return 0xfa;
    }
    message.faultEpoch = context->pendingActions.generation;
    ++context->scheduledActions;
    auto status = osMessageQueuePut(commandFifo, &message, 0, 0);
    if (status == osOK) context->pendingActions.accepted(close);
    if (status != osOK) --context->scheduledActions;
    else if (exclusive) {
        teachPending = true;
        teachEpoch = context->stopEpoch;
    }
    __set_PRIMASK(mask);
    if (status != osOK) return 0xff;
    return GetSpace();
}
bool DummyRobot::CommandHandler::Pop(char* buffer, size_t capacity, uint32_t timeout)
{
    if (!buffer || capacity == 0) return false;
    CommandMessage message{};
    if (osMessageQueueGet(commandFifo, &message, nullptr, timeout) != osOK) return false;
    activeChannel = message.channel;
    activeRequest = message.request;
    activeFaultEpoch = message.faultEpoch;
    message.text[sizeof(message.text) - 1] = 0;
    strncpy(buffer, message.text, capacity - 1);
    buffer[capacity - 1] = 0;
    return true;
}
std::string DummyRobot::CommandHandler::Pop(uint32_t timeout)
{
    char buffer[sizeof(CommandMessage::text)] = {};
    return Pop(buffer, sizeof(buffer), timeout) ? std::string(buffer) : std::string();
}
uint32_t DummyRobot::CommandHandler::GetSpace() { return osMessageQueueGetSpace(commandFifo); }
void DummyRobot::CommandHandler::ClearFifo()
{
    uint32_t mask = __get_PRIMASK();
    __disable_irq();
    uint32_t removed = 16 - GetSpace();
    osMessageQueueReset(commandFifo);
    context->scheduledActions = context->scheduledActions >= removed ? context->scheduledActions - removed : 0;
    if (!context->scheduledActions) teachPending = false;
    // 关闭入队后不再接受其他动作，因此只要清掉了队尾就不存在排队中的关闭。
    if (removed || !context->scheduledActions) context->pendingActions.complete(true);
    __set_PRIMASK(mask);
}
uint32_t DummyRobot::CommandHandler::ParseCommand(const char* command)
{
    if (!command || !command[0]) return GetSpace();
    float values[6] = {}, speed = context->GetJointSpeed();
    int action = -1, amount = -1;
    const bool valid = MotionParser::Parse(command, values, speed, &action, &amount);
    for (;;) {
        uint32_t mask = __get_PRIMASK();
        __disable_irq();
        // 已出队但尚未执行的命令同样作废；即使已经恢复也不能重放故障前的任务。
        if (context->pendingActions.cancelled(activeFaultEpoch)) {
            context->pendingActions.complete(!strcmp(command, "!CLOSE"));
            teachPending = false;
            --context->scheduledActions;
            __set_PRIMASK(mask);
            TransactionSink output(Output(activeChannel), activeRequest);
            Respond(output, "%s Error: cancelled_after_fault", !strcmp(command, "!CLOSE") ? "Close" : "Task");
            return GetSpace();
        }
        // 急停使此前的扶稳确认失效，恢复后不能延迟执行失能。
        if (teachPending && (teachEpoch != context->stopEpoch ||
            (context->IsTeaching() && !context->AllowsTeachCommand(command)))) {
            teachPending = false;
            --context->scheduledActions;
            __set_PRIMASK(mask);
            TransactionSink output(Output(activeChannel), activeRequest);
            Respond(output, "Teach Error: interrupted");
            return GetSpace();
        }
        bool ready = context->robotState == STATE_NORMAL || context->AllowsTeachCommand(command);
        if (ready && teachPending) context->editEpoch = teachEpoch;
        if (ready) {
            context->groupActive = valid && action >= 0;
            context->taskActive = true;
        }
        __set_PRIMASK(mask);
        if (ready) break;
        osDelay(5);
    }
    context->NotifyWorkStart();
    uint32_t faultMask = __get_PRIMASK();
    __disable_irq();
    if (context->robotState != STATE_EMERGENCY_STOP && (!teachPending || context->stopEpoch == teachEpoch))
        context->motionFault = {};
    __set_PRIMASK(faultMask);
    TransactionSink executionOutput(Output(activeChannel), activeRequest);
    Respond(executionOutput, "Task Executing");
    bool ok = false;
    const char* tag = "Move";
    if (strcmp(command, "!START") == 0) { tag = "Started"; ok = context->Startup(); }
    else if (strcmp(command, "!TEACH_ON") == 0) { tag = "TeachOn"; ok = context->EnterTeach(); }
    else if (strcmp(command, "!TEACH_DRAG") == 0) { tag = "TeachDrag"; ok = context->EnterTeach(); }
    else if (strcmp(command, "!TEACH_EDIT") == 0) { tag = "TeachEdit"; ok = context->EnterTeach(true); }
    else if (strcmp(command, "!TEACH_OFF") == 0) { tag = "TeachOff"; ok = context->ExitTeach(); }
    else if (strcmp(command, "!HOME") == 0) { tag = "Home"; ok = context->Homing(); }
    else if (strcmp(command, "!RESET") == 0) { tag = "Reset"; ok = context->Resting(); }
    else if (strcmp(command, "!CLOSE") == 0) { tag = "Close"; ok = context->Shutdown(); }
    else if (strcmp(command, "!DISABLE") == 0) { tag = "Disable"; ok = context->DisableForMaintenance(); }
    else if (strcmp(command, "!CALIBRATION") == 0) {
        tag = "Calibration";
        const bool armOk = context->CalibrateHomeOffset();
        // 六轴零点标定始终执行；手爪在线才执行原有手爪标定，离线明确返回 hand_offline。
        if (armOk) ok = context->CalibrateHand();
    }
    else if (strcmp(command, "!HD_ZERO") == 0) {
        tag = "HD_ZERO";
        ok = context->CalibrateHand();
    }
    else if (strcmp(command, "!HD_EN") == 0) { tag = "HD_EN"; ok = context->SetHandEnable(true); }
    else if (strcmp(command, "!HD_DIS") == 0) { tag = "HD_DIS"; ok = context->SetHandEnable(false); }
    else if (strncmp(command, "!HD_", 4) == 0) {
        tag = strncmp(command, "!HD_POS", 7) == 0 ? "HD_POS" : (strcmp(command, "!HD_O") == 0 ? "HD_O" : "HD_C");
        ok = context->RunHand(command);
    } else {
        if (valid && (action < 0 || context->GroupReady(action, amount)) &&
            context->EnsureHomed() && context->WaitReady()) {
            context->SetJointSpeed(speed);
            bool targetOk = command[0] == '@' ? context->MoveL(values[0], values[1], values[2], values[3], values[4], values[5]) :
                context->MoveJ(values[0], values[1], values[2], values[3], values[4], values[5]);
            if (targetOk) {
                auto target = context->targetJoints;
                ok = context->RunPose(target, speed);
                if (ok && action >= 0) ok = context->RunGroupHand(action, amount);
            }
        }
    }
    uint32_t mask = __get_PRIMASK();
    __disable_irq();
    if (teachPending && context->stopEpoch != teachEpoch) {
        ok = false;
        context->hasPendingResumeTarget = false;
        if (!strcmp(context->motionFault.reason, "none")) context->motionFault.reason = "teach_interrupted";
    }
    context->taskActive = false;
    context->groupActive = false;
    context->pendingActions.complete(!strcmp(command, "!CLOSE"));
    teachPending = false;
    --context->scheduledActions;
    const bool pauseAfterAction = context->pauseRequested && context->robotState == STATE_NORMAL;
    if (pauseAfterAction) {
        context->pauseRequested = false;
        context->robotState = STATE_PAUSED;
    }
    __set_PRIMASK(mask);
    if (pauseAfterAction) context->SetRGBAutoSubState(RGB::AUTO_PAUSED);
    else context->NotifyWorkDone();
    TransactionSink output(Output(activeChannel), activeRequest);
    if (ok && strcmp(command, "!CALIBRATION") == 0) {
        Respond(output, "Calibration OK ARM:1 HAND:1 HAND_CAL:%lu HAND_REF:%lu STATE:%s",
                context->IsHandCalibrationValid() ? 1ul : 0ul,
                context->HasHandReference() ? 1ul : 0ul,
                context->StateName());
    }
    else if (ok && strcmp(command, "!HD_ZERO") == 0) {
        char closed[24];
        char opened[24];
        FormatFixed(closed, sizeof(closed), context->hand2->ClosedAngle, 2);
        FormatFixed(opened, sizeof(opened), context->hand2->OpenedAngle, 2);
        Respond(output, "HD_ZERO OK MIN:%s MAX:%s STATE:%s", closed, opened, context->StateName());
    }
    else if (ok && TeachCommands::isSwitch(command))
        Respond(output, "%s OK STATE:%s TEACH_MODE:%s", tag, context->StateName(), context->TeachModeName());
    else if (ok && action >= 0) {
        char feedback[16];
        if (const char* reason = context->ReadHandFeedback(feedback))
            Respond(output, "Move Error: hand_feedback_invalid HAND_REASON:%s", reason);
        else if (amount >= 0)
            Respond(output, "Move OK STATE:%s ACTION:%d:%d %s", context->StateName(), action, amount, feedback);
        else
            Respond(output, "Move OK STATE:%s ACTION:%d %s", context->StateName(), action, feedback);
    }
    else if (ok) Respond(output, "%s OK STATE:%s", tag, context->StateName());
    else {
        const auto& fault = context->motionFault;
        // 排队期间整机已被 CLOSE 等命令失能时，动作直接失败且不记录故障；原因字段明确为未使能。
        const char* reason = strcmp(fault.reason, "none") == 0 && !context->IsEnabled() ? "not_enabled" : fault.reason;
        char faultError[24];
        FormatFixed(faultError, sizeof(faultError), fault.error, 2);
        Respond(output, "%s Error: task_failed state=%s reason=%s node=%lu age_ms=%lu error_deg=%s finished=%lu stalled=%lu",
                tag, context->StateName(), reason, fault.node, fault.feedbackAge,
                faultError, fault.finished, fault.stalled);
    }
    return GetSpace();
}
uint32_t DummyRobot::CommandHandler::ParseCommand(const std::string& command)
{
    return ParseCommand(command.c_str());
}

void DummyRobot::SetJointSpeed(float value)
{
    if (std::isfinite(value) && value > 0 && value <= 100) jointSpeed = value;
}
void DummyRobot::SetJointAcceleration(float value)
{
    if (!std::isfinite(value) || value <= 0 || value > 100) return;
    for (int n = 1; n <= 6; ++n) motorJ[n]->SetAcceleration(value / 100 * DEFAULT_JOINT_ACCELERATION_BASES.a[n - 1]);
}
void DummyRobot::SetCommandMode(uint32_t mode)
{
    if (mode < 1 || mode > 4 || taskActive) return;
    commandMode = static_cast<CommandMode>(mode);
    jointSpeedRatio = mode == COMMAND_CONTINUES_TRAJECTORY ? 0.3f : 1.0f;
    ApplyModeAcceleration();
}
const char* DummyRobot::ModeName() const
{
    switch (commandMode) {
        case COMMAND_TARGET_POINT_SEQUENTIAL: return "顺序点位";
        case COMMAND_TARGET_POINT_INTERRUPTABLE: return "可中断点位";
        case COMMAND_CONTINUES_TRAJECTORY: return "连续轨迹";
        case COMMAND_MOTOR_TUNING: return "电机调参";
        default: return "未知";
    }
}
void DummyRobot::ApplyModeAcceleration()
{
    SetJointAcceleration(commandMode == COMMAND_CONTINUES_TRAJECTORY ? DEFAULT_JOINT_ACCELERATION_HIGH : DEFAULT_JOINT_ACCELERATION_LOW);
}
void DummyRobot::PollJointAngle()
{
    // 定向轮询避免子板同时应答广播，低优先级节点因仲裁丢失反馈。
    // 手爪（节点 7）也必须轮询：子板 CAN 安全看门狗在使能后 500 ms 收不到帧就会锁存停机。
    motorJ[feedbackNode]->UpdateAngle();
    feedbackNode = feedbackNode == 7 ? 1 : feedbackNode + 1;
}
void DummyRobot::MarkNodesEnabled(uint8_t first, uint8_t last)
{
    const uint32_t now = HAL_GetTick();
    if (first <= 7 && last >= 7) hand2->ClearClosingContact();
    for (uint8_t n = first; n <= last; ++n) motorJ[n]->enableTick = now;
}
void DummyRobot::MonitorSafetyLatch()
{
    // 子板锁存后电机停机但仍应答查询，REF 不处理就会出现“整机使能、某个电机已失能”。
    if (!isEnabled || enableTransitionActive ||
        (robotState != STATE_NORMAL && robotState != STATE_PAUSED && !IsEditMode())) return;
    const uint32_t now = HAL_GetTick();
    // 用户已执行 !RESUME：整机本来就是使能状态，直接清除锁存，不需要再 !START。
    const bool clearing = static_cast<int32_t>(latchClearUntil - now) > 0;
    for (int n = 1; n <= 7; ++n) {
        auto* motor = motorJ[n];
        if (n == 7 && !hand2->enabledFlag) continue;
        const bool fresh = motor->angleSequence != 0 && now - motor->lastAngleTick <= 250;
        // 只信任使能指令发出 50 ms 后收到的状态，避免使能前的旧锁存状态误报。
        const bool afterEnable = static_cast<int32_t>(motor->lastAngleTick - motor->enableTick) > 50;
        if (!fresh || !afterEnable || !motor->safetyLatched) continue;
        if (clearing && !IsEditMode()) {
            // 锁存只能由失能指令清除：对该节点先失能再使能，恢复原有使能状态。
            if (n == 7) handDisableAuthorized = true; else disableAuthorized = true;
            motor->CtrlStepMotor::SetEnable(false);
            handDisableAuthorized = false;
            disableAuthorized = false;
            motor->CtrlStepMotor::SetEnable(true);
            MarkNodesEnabled(static_cast<uint8_t>(n), static_cast<uint8_t>(n));
            continue;
        }
        TryMotionFault("node_safety_latched", n, 0, stopEpoch);
        return;
    }
}
void DummyRobot::MonitorIdleHolding()
{
    // 编辑与普通模式均要求空闲时保持，拖动失能时不检测。
    const bool idle = isEnabled && (robotState == STATE_NORMAL || IsEditMode()) && !taskActive && !armMotionActive &&
        !maintenanceActive && !enableTransitionActive && !pauseRequested &&
        commandMode != COMMAND_MOTOR_TUNING;
    const uint32_t now = HAL_GetTick();
    for (int n = 1; n <= 6; ++n) {
        auto* motor = motorJ[n];
        // 反馈过期时无法判断保持状态，不在这里处理。
        const bool fresh = motor->angleSequence != 0 && now - motor->lastAngleTick <= 250;
        if (!idle || !fresh || motor->state == CtrlStepMotor::FINISH) {
            idleNotHoldingSince[n - 1] = 0;
            continue;
        }
        if (idleNotHoldingSince[n - 1] == 0) {
            idleNotHoldingSince[n - 1] = now ? now : 1;
            continue;
        }
        if (now - idleNotHoldingSince[n - 1] <= 1000) continue;
        idleNotHoldingSince[n - 1] = 0;
        if (TryMotionFault("arm_idle_joint_not_holding", n,
                           targetJoints.a[n - 1] - currentJoints.a[n - 1], stopEpoch)) return;
    }
}
void DummyRobot::UpdateJointAngles()
{
    for (int n = 1; n <= 6; ++n) motorJ[n]->UpdateAngle();
}
void DummyRobot::UpdateJointAnglesCallback()
{
    uint8_t flags = 0;
    for (int n = 1; n <= 6; ++n) {
        currentJoints.a[n - 1] = motorJ[n]->angle + initPose.a[n - 1];
        if (motorJ[n]->state == CtrlStepMotor::FINISH) flags |= 1 << n;
    }
    jointsStateFlag = flags;
}
void DummyRobot::UpdateJointPose6D()
{
    dof6Solver->SolveFK(currentJoints, currentPose6D);
    currentPose6D.X *= 1000;
    currentPose6D.Y *= 1000;
    currentPose6D.Z *= 1000;
}
bool DummyRobot::IsMoving() { return armMotionActive; }
bool DummyRobot::IsEnabled() { return isEnabled; }
void DummyRobot::Reboot() { if (robotState == STATE_NORMAL && !taskActive) { motorJ[ALL]->Reboot(); osDelay(500); HAL_NVIC_SystemReset(); } }
void DummyRobot::RebootRef() { if (robotState == STATE_NORMAL && !taskActive) { osDelay(200); HAL_NVIC_SystemReset(); } }
bool DummyRobot::MotionReady()
{
    const bool armEnabled = WaitReady();
    return handCalibrationActive ? hand2->isEnabled() : armEnabled;
}
bool DummyRobot::SaveNodeOffset(uint8_t node)
{
    if (!MotionReady()) return false;
    bool sent = motorJ[node]->ApplyPositionAsHome();
    if (!sent && robotState == STATE_EMERGENCY_STOP) {
        if (!MotionReady()) return false;
        sent = motorJ[node]->ApplyPositionAsHome();
    }
    if (!sent) return false;
    for (int attempt = 0; attempt < 40; ++attempt) {
        if (!MotionReady()) return false;
        motorJ[node]->QueryConfigSaved();
        for (int wait = 0; wait < 10 && !motorJ[node]->configQueryDone; ++wait) osDelay(5);
        if (motorJ[node]->configQueryDone && motorJ[node]->configSaved) {
            const uint32_t sequence = motorJ[node]->angleSequence;
            motorJ[node]->UpdateAngle();
            for (int wait = 0; wait < 10 && motorJ[node]->angleSequence == sequence; ++wait) osDelay(5);
            if (motorJ[node]->angleSequence != sequence &&
                std::isfinite(motorJ[node]->angle) && fabsf(motorJ[node]->angle) <= 0.5f)
                return true;
        }
        osDelay(10);
    }
    return false;
}
bool DummyRobot::WaitNodeSafetyLatchClear(uint8_t node, uint32_t timeoutMs,
                                          bool requirePostEnableSamples)
{
    if (node < 1 || node > 7 || !motorJ[node] || !motorJ[node]->isOnline)
        return false;
    auto* motor = motorJ[node];
    const uint32_t start = HAL_GetTick();
    uint8_t cleanSamples = 0;
    while (HAL_GetTick() - start < timeoutMs) {
        const uint32_t before = motor->angleSequence;
        if (!motor->RequestAngle()) return false;
        const uint32_t requestTick = HAL_GetTick();
        while (motor->angleSequence == before && HAL_GetTick() - requestTick < 45)
            osDelay(1);
        const bool fresh = motor->angleSequence != before;
        const bool afterEnable = !requirePostEnableSamples ||
            static_cast<int32_t>(motor->lastAngleTick - motor->enableTick) >= 50;
        if (fresh && afterEnable && !motor->safetyLatched) {
            if (++cleanSamples >= 2) return true;
        } else {
            cleanSamples = 0;
        }
        osDelay(5);
    }
    return false;
}
bool DummyRobot::WaitNodesSafetyLatchClear(uint8_t first, uint8_t last,
                                           uint32_t timeoutMs,
                                           bool requirePostEnableSamples)
{
    if (first < 1 || last > 7 || first > last) return false;
    uint8_t cleanSamples[8] = {};
    const uint32_t start = HAL_GetTick();
    while (HAL_GetTick() - start < timeoutMs) {
        bool allClear = true;
        for (uint8_t node = first; node <= last; ++node) {
            auto* motor = motorJ[node];
            if (!motor || !motor->isOnline) return false;
            const uint32_t before = motor->angleSequence;
            if (!motor->RequestAngle()) return false;
            const uint32_t requestTick = HAL_GetTick();
            while (motor->angleSequence == before && HAL_GetTick() - requestTick < 45)
                osDelay(1);
            const bool fresh = motor->angleSequence != before;
            const bool afterEnable = !requirePostEnableSamples ||
                static_cast<int32_t>(motor->lastAngleTick - motor->enableTick) >= 50;
            if (fresh && afterEnable && !motor->safetyLatched) {
                if (cleanSamples[node] < 2) ++cleanSamples[node];
            } else {
                cleanSamples[node] = 0;
            }
            if (cleanSamples[node] < 2) allClear = false;
        }
        if (allClear) return true;
        osDelay(5);
    }
    return false;
}
bool DummyRobot::PrepareArmForCalibration()
{
    // 逐节点失能，避免广播帧丢失时留下单个节点的安全锁存。
    disableAuthorized = true;
    bool disabled = true;
    for (uint8_t n = 1; n <= 6; ++n)
        disabled = motorJ[n]->CtrlStepMotor::SetEnable(false) && disabled;
    disableAuthorized = false;
    if (!disabled) {
        motionFault.reason = "disable_failed";
        motionFault.node = 0;
        return false;
    }
    if (!WaitNodesSafetyLatchClear(1, 6, 500, false)) {
        motionFault.reason = "safety_latch_not_cleared";
        motionFault.node = 0;
        for (uint8_t n = 1; n <= 6; ++n) {
            if (motorJ[n]->safetyLatched) {
                motionFault.node = n;
                break;
            }
        }
        return false;
    }

    // 标定准备阶段保持整机未使能，防止安全监视线程在逐节点确认期间抢先急停。
    enableTransitionActive = true;
    for (uint8_t n = 1; n <= 6; ++n) {
        auto* motor = motorJ[n];
        if (!motor->CtrlStepMotor::SetEnable(true)) {
            motionFault.reason = "enable_failed";
            motionFault.node = n;
            disabled = false;
            break;
        }
        MarkNodesEnabled(n, n);
        // 使能后立即发送有效控制帧，避免子板安全看门狗在首个查询前锁存。
        if (!motor->SetCurrentSetPoint(0.0f) || !WaitNodeSafetyLatchClear(n, 500, true)) {
            motionFault.reason = "safety_latch_after_enable";
            motionFault.node = n;
            disabled = false;
            break;
        }
    }
    enableTransitionActive = false;
    if (!disabled) {
        disableAuthorized = true;
        for (uint8_t n = 1; n <= 6; ++n)
            motorJ[n]->CtrlStepMotor::SetEnable(false);
        disableAuthorized = false;
        isEnabled = false;
        return false;
    }
    isEnabled = true;
    return true;
}
bool DummyRobot::PrepareHandForCalibration()
{
    if (!motorJ[7]->isOnline) {
        motionFault.reason = "hand_offline";
        motionFault.node = 7;
        return false;
    }
    // 手爪安全锁存只能由失能命令清除，不能直接依赖再次使能。
    handDisableAuthorized = true;
    const bool disabled = hand2->CtrlStepMotor::SetEnable(false);
    handDisableAuthorized = false;
    if (!disabled || !WaitNodeSafetyLatchClear(7, 250, false)) {
        motionFault.reason = disabled ? "hand_safety_latch_not_cleared" : "hand_disable_send_failed";
        motionFault.node = 7;
        return false;
    }
    if (!hand2->SetEnable(true)) {
        handDisableAuthorized = true;
        hand2->CtrlStepMotor::SetEnable(false);
        handDisableAuthorized = false;
        hand2->enabledFlag = false;
        motionFault.reason = "hand_enable_failed";
        motionFault.node = 7;
        return false;
    }
    MarkNodesEnabled(7, 7);
    // 手爪使能后立即发送有效控制帧，避免安全看门狗在首个查询前锁存。
    if (!hand2->SetCurrentSetPoint(0.0f) || !WaitNodeSafetyLatchClear(7, 500, true)) {
        handDisableAuthorized = true;
        hand2->CtrlStepMotor::SetEnable(false);
        handDisableAuthorized = false;
        hand2->enabledFlag = false;
        motionFault.reason = "hand_enable_failed";
        motionFault.node = 7;
        return false;
    }
    hand2->enabledFlag = true;
    return true;
}
bool DummyRobot::CalibrateHomeOffset()
{
    // 允许从失能状态开始；先确认当前姿态，再临时使能并在结束时恢复失能。
    // 标准零点姿态是 REST_POSE，处于该姿态时直接写入六轴零点，不再强制移动。
    // 仍兼容旧的 L 姿态流程，避免已有现场标定规程失效。
    if (IsEnabled()) {
        motionFault.reason = "disable_first";
        motionFault.node = 0;
        return false;
    }
    for (uint8_t n = 1; n <= 6; ++n) {
        if (!CheckNodeOnline(n)) {
            motionFault.reason = "arm_offline";
            motionFault.node = n;
            return false;
        }
    }

    // 标定前刷新六轴反馈，禁止使用过期角度判断标定姿态。
    for (uint8_t n = 1; n <= 6; ++n) {
        auto* motor = motorJ[n];
        const uint32_t before = motor->angleSequence;
        if (!motor->RequestAngle()) {
            motionFault.reason = "calibration_feedback_send_failed";
            motionFault.node = n;
            return false;
        }
        const uint32_t start = HAL_GetTick();
        while (motor->angleSequence == before && HAL_GetTick() - start < 45)
            osDelay(1);
        if (motor->angleSequence == before || HAL_GetTick() - motor->lastAngleTick > 250) {
            motionFault.reason = "calibration_feedback_timeout";
            motionFault.node = n;
            return false;
        }
    }
    UpdateJointAnglesCallback();

    constexpr float calibrationPoseTolerance = 2.0f;
    bool atRestPose = true;
    bool atTeachPose = true;
    for (int i = 0; i < 6; ++i) {
        atRestPose = atRestPose &&
            std::fabs(currentJoints.a[i] - REST_POSE.a[i]) <= calibrationPoseTolerance;
        atTeachPose = atTeachPose &&
            std::fabs(currentJoints.a[i] - teachHome.a[i]) <= calibrationPoseTolerance;
    }
    if (!atRestPose && !atTeachPose) {
        motionFault.reason = "calibration_pose_required";
        motionFault.node = 0;
        return false;
    }

    if (!PrepareArmForCalibration()) return false;
    const auto disableForCalibration = [&]() {
        if (!IsEnabled()) return true;
        if (robotState != STATE_NORMAL) return false;
        disableAuthorized = true;
        const bool disabled = SetEnable(false);
        disableAuthorized = false;
        return disabled && !IsEnabled();
    };
    const auto fail = [&]() {
        // 保留已经记录的原始故障原因（如子板安全锁存触发的急停），
        // 只在尚无故障信息时才用 disable_failed 占位，避免掩盖真实原因。
        if (!disableForCalibration() && strcmp(motionFault.reason, "none") == 0) {
            motionFault.reason = "disable_failed";
            motionFault.node = 0;
        }
        return false;
    };

    // 当前已在标准零点/REST 姿态：零点写入后保持该姿态，不再执行旧的二次大幅运动。
    if (atRestPose) {
        for (int n = 1; n <= 6; ++n) if (!SaveNodeOffset(n)) {
            if (robotState == STATE_NORMAL) {
                if (strcmp(motionFault.reason, "none") == 0) {
                    motionFault.reason = "node_offset_save_failed";
                    motionFault.node = static_cast<uint32_t>(n);
                }
                return fail();
            }
            commandHandler.EmergencyStop();
            return false;
        }
        initPose = REST_POSE;
        UpdateJointAnglesCallback();
        isHomed = false;
        return disableForCalibration();
    }

    // 旧兼容流程：现场位于 L 姿态时，先写入第一次零点，再低速移动到 REST 后再次写入。
    isHomed = false;
    for (int n = 1; n <= 6; ++n) if (!SaveNodeOffset(n)) {
        // 节点零点写入失败：正常状态下记录具体节点便于定位；
        // 已进入急停说明子板已报告故障，保留其原始原因不再覆盖。
        if (robotState == STATE_NORMAL) {
            if (strcmp(motionFault.reason, "none") == 0) {
                motionFault.reason = "node_offset_save_failed";
                motionFault.node = n;
            }
            return fail();
        }
        commandHandler.EmergencyStop();
        return false;
    }
    initPose = DOF6Kinematic::Joint6D_t(0, 0, 90, 0, 0, 0);
    UpdateJointAngles();
    osDelay(30);
    if (!Resting()) return fail();
    for (int n = 1; n <= 6; ++n) if (!SaveNodeOffset(n)) {
        if (robotState == STATE_NORMAL) return fail();
        commandHandler.EmergencyStop();
        return false;
    }
    initPose = REST_POSE;
    UpdateJointAngles();
    osDelay(30);
    if (!disableForCalibration()) {
        // 同样保留已有的原始故障原因
        if (strcmp(motionFault.reason, "none") == 0) {
            motionFault.reason = "disable_failed";
            motionFault.node = 0;
        }
        return false;
    }
    return true;
}
bool DummyRobot::CalibrateHand()
{
    if (!motorJ[7]->isOnline) {
        motionFault.reason = "hand_offline";
        motionFault.node = 7;
        return false;
    }
    // 标定结束要写 REF Flash：只能在整机失能时执行，标定期间只使能手爪，写入前再失能手爪，
    // 保证擦写 Flash 时所有子板都处于停止状态，CAN 暂停不会触发看门狗。
    if (isEnabled) {
        motionFault.reason = "disable_first";
        motionFault.node = 7;
        return false;
    }
    InvalidateHandCalibration();
    handReferenced = false;
    // 子板看门狗锁存只能由失能指令清除，REF 重启也不会清除；锁存时使能指令会被忽略，
    // 所以先发失能再使能（与 !START 相同）。
    if (!PrepareHandForCalibration()) return false;
    handCalibrationActive = true;
    // 用可抢占的电流动作确认两端限位；在闭合限位处把子板零点设为 0。
    bool ok = RunHand("!HD_O", false) && RunHand("!HD_C", false) && SaveNodeOffset(7);
    if (ok) {
        hand2->UpdateAngle();
        osDelay(30);
        hand2->ClosedAngle = hand2->angle;
        ok = RunHand("!HD_O", false);
    }
    if (ok) {
        hand2->OpenedAngle = hand2->angle;
        if (fabsf(hand2->OpenedAngle - hand2->ClosedAngle) < 1) {
            motionFault.reason = "hand_stroke_too_small";
            motionFault.node = 7;
            ok = false;
        }
    }
    if (ok) ok = RunHand("!HD_C", false);
    handDisableAuthorized = true;
    const bool disabled = hand2->SetEnable(false);
    handDisableAuthorized = false;
    handCalibrationActive = false;
    if (!ok || !disabled) return false;
    if (!StoreHandCalibration()) {
        motionFault.reason = "hand_calibration_save_failed";
        motionFault.node = 7;
        return false;
    }
    handCalibrationValid = true;
    handReferenced = true;
    return true;
}
bool DummyRobot::StoreHandCalibration()
{
    HandCalibrationRecord record{
        HAND_CALIBRATION_MAGIC,
        hand2->ClosedAngle,
        hand2->OpenedAngle,
        0
    };
    record.checksum = HandCalibrationChecksum(record);
    eeprom.put(EEPROM_ADDR_HAND_CALIBRATION, record);
    HandCalibrationRecord verify = {};
    eeprom.get(EEPROM_ADDR_HAND_CALIBRATION, verify);
    return verify.magic == HAND_CALIBRATION_MAGIC &&
        std::isfinite(verify.closed) && std::isfinite(verify.opened) &&
        fabsf(verify.opened - verify.closed) >= 1 &&
        verify.checksum == HandCalibrationChecksum(verify);
}
bool DummyRobot::ReReferenceHandAtOpenLimit()
{
    float offset = 0;
    if (!hand2->reduction || !HandPosition::openOffset(hand2->angle - hand2->OpenedAngle,
            360.0f / hand2->reduction, handReferenced, offset)) return false;
    hand2->OpenedAngle += offset;
    hand2->ClosedAngle += offset;
    return true;
}
void DummyRobot::InvalidateHandCalibration()
{
    handCalibrationValid = false;
    HandCalibrationRecord invalid = {};
    eeprom.put(EEPROM_ADDR_HAND_CALIBRATION, invalid);
}
bool DummyRobot::CheckNodeOnline(uint8_t node)
{
    if (node < 1 || node > 7) return false;
    constexpr uint32_t attempts = 3;
    constexpr uint32_t responseWaitMs = 25;
    for (uint32_t attempt = 0; attempt < attempts; ++attempt) {
        const uint32_t queryTick = HAL_GetTick();
        const bool sent = motorJ[node]->QueryOnlineChecked();
        while (sent && !motorJ[node]->isOnline && HAL_GetTick() - queryTick < responseWaitMs)
            osDelay(2);
        if (motorJ[node]->isOnline) return true;
        osDelay(2);
    }
    return false;
}
bool DummyRobot::CheckAllNodesOnline()
{
    allNodesOnline = true;
    for (int n = 1; n <= 7; ++n)
        if (!CheckNodeOnline(static_cast<uint8_t>(n))) allNodesOnline = false;
    return allNodesOnline;
}
void DummyRobot::OnlineCheckTick(uint32_t) { /* 查询由通信工作线程负责，RGB 线程不等待 CAN。 */ }
namespace {
struct RgbStorage {
    uint32_t read(uint32_t pos) const {
        uint32_t value;
        return eeprom.get(pos, value);
    }
    bool append(uint32_t pos, uint32_t value) const {
        return eeprom_append_word(pos, value);
    }
    bool compact(uint32_t value) const {
        // 仅整机失能且持有维护锁时允许整理，保留前 64 字节中的其他配置。
        for (uint32_t pos = RgbMemory::first; pos < RgbMemory::end; ++pos)
            eeprom.update(pos, 0xff);
        eeprom.put(RgbMemory::first, value);
        if (eeprom_matches_flash()) return true;
        eeprom_buffer_fill();
        return false;
    }
};
static_assert(RgbMemory::end <= E2END + 1);
static_assert(EEPROM_ADDR_HAND_CALIBRATION + sizeof(HandCalibrationRecord) <= RgbMemory::first);
}

RgbMemory::Result DummyRobot::SetRGBEnable(bool enabled)
{
    RgbStorage storage;
    const bool canErase = maintenanceActive && !IsEnabled() && !hand2->isEnabled() &&
        !scheduledActions && !TaskActive() && robotState == STATE_NORMAL;
    const auto result = RgbMemory::store(storage, enabled, canErase);
    if (result == RgbMemory::Result::Saved) isRGBEnabled = enabled;
    return result;
}
bool DummyRobot::GetRGBEnabled() { return isRGBEnabled; }
void DummyRobot::SetRGBMode(uint32_t mode) { if (mode <= 11) { rgbMode = mode; SaveRGBModeToEEPROM(); } }
uint32_t DummyRobot::GetRGBMode() { return rgbMode; }
void DummyRobot::LoadRGBModeFromEEPROM()
{
    const auto mode = eeprom.read(EEPROM_ADDR_RGB_MODE);
    rgbMode = mode <= 11 ? mode : 11;
    isRGBEnabled = RgbMemory::load([](uint32_t pos) { return RgbStorage{}.read(pos); }).enabled;
}
void DummyRobot::LoadHandCalibrationFromEEPROM()
{
    HandCalibrationRecord record = {};
    eeprom.get(EEPROM_ADDR_HAND_CALIBRATION, record);
    const bool valid = record.magic == HAND_CALIBRATION_MAGIC &&
        std::isfinite(record.closed) && std::isfinite(record.opened) &&
        fabsf(record.opened - record.closed) >= 1 &&
        record.checksum == HandCalibrationChecksum(record);
    handCalibrationValid = valid;
    if (valid) {
        hand2->ClosedAngle = record.closed;
        hand2->OpenedAngle = record.opened;
    }
}
void DummyRobot::SaveRGBModeToEEPROM()
{
    eeprom.write(EEPROM_ADDR_RGB_MODE, static_cast<uint8_t>(rgbMode));
    eeprom.commit();
}
void DummyRobot::SetRGBAutoSubState(uint8_t state)
{
    // 动画计步只由 RGB 线程读写，其他线程仅发布状态。
    const auto next = static_cast<RGB::AutoSubState>(state);
    if (rgb.autoSubState != next)
        autoIdleTickMs = 0;
    rgb.autoSubState = next;
}
void DummyRobot::NotifyWorkStart() { if (robotState == STATE_NORMAL) SetRGBAutoSubState(RGB::AUTO_WORKING); }
void DummyRobot::NotifyWorkDone()
{
    if (robotState == STATE_NORMAL) SetRGBAutoSubState(scheduledActions ? RGB::AUTO_WORKING : RGB::AUTO_COMPLETE);
}
void DummyRobot::OnHandActionRGBHook(bool) { NotifyWorkStart(); }
void DummyRobot::AutoModeIdleTick(uint32_t delta)
{
    // 自动模式只根据当前机器人状态决定灯效，避免手动模式残留状态干扰。
    // 优先级：急停 > 暂停 > 工作中 > 完成提示 > 待机。
    static RGB::AutoSubState previous = RGB::AUTO_STANDBY;
    RGB::AutoSubState desired = RGB::AUTO_STANDBY;
    if (robotState == STATE_TEACHING)
        desired = RGB::AUTO_TEACHING;
    else if (robotState == STATE_EMERGENCY_STOP)
        desired = RGB::AUTO_ESTOP;
    else if (robotState == STATE_PAUSED)
        desired = RGB::AUTO_PAUSED;
    else if (taskActive || armMotionActive || scheduledActions != 0)
        desired = RGB::AUTO_WORKING;
    else if (rgb.autoSubState == RGB::AUTO_COMPLETE)
    {
        desired = RGB::AUTO_COMPLETE;
        autoIdleTickMs += delta;
        if (autoIdleTickMs >= AUTO_IDLE_THRESHOLD_MS)
        {
            desired = RGB::AUTO_STANDBY;
            autoIdleTickMs = 0;
        }
    }
    else
    {
        autoIdleTickMs = 0;
    }

    if (desired != previous)
    {
        previous = desired;
        rgb.autoSubState = desired;
        rgb.ResetEffectSteps();
    }
}
void DummyRobot::TuningHelper::SetTuningFlag(uint8_t flag) { tuningFlag = flag; }
void DummyRobot::TuningHelper::Tick(uint32_t) { /* 调试模式也必须通过统一动作队列。 */ }
void DummyRobot::TuningHelper::SetFreqAndAmp(float freq, float amp) { frequency = freq; amplitude = amp; }
