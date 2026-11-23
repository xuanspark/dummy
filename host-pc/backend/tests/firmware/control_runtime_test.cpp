#include "common_inc.h"
#include "motion_parser.hpp"
#include "eeprom_interface.h"
#include <deque>
#include <vector>
#include <string>
#include <functional>
#include <stdexcept>
#include <iostream>
#include <algorithm>

// 编译真实主控调度和协议源文件，只替代 RTOS、CAN、EEPROM 与运动学硬件边界。
struct Queue { size_t capacity, size; std::deque<std::vector<uint8_t>> items; };
void* osMessageQueueNew(uint32_t capacity, uint32_t size, const void*) { return new Queue{capacity, size, {}}; }
int osMessageQueuePut(void* handle, const void* data, uint8_t, uint32_t)
{
    auto& queue = *static_cast<Queue*>(handle);
    if (queue.items.size() == queue.capacity) return 1;
    auto* bytes = static_cast<const uint8_t*>(data);
    queue.items.emplace_back(bytes, bytes + queue.size);
    return osOK;
}
int osMessageQueueGet(void* handle, void* data, uint8_t*, uint32_t)
{
    auto& queue = *static_cast<Queue*>(handle);
    if (queue.items.empty()) return 1;
    memcpy(data, queue.items.front().data(), queue.size);
    queue.items.pop_front();
    return osOK;
}
uint32_t osMessageQueueGetSpace(void* handle) { auto& q = *static_cast<Queue*>(handle); return q.capacity - q.items.size(); }
void osMessageQueueReset(void* handle) { static_cast<Queue*>(handle)->items.clear(); }
void* osThreadNew(void (*)(void*), void*, const osThreadAttr_t*) { return reinterpret_cast<void*>(1); }
uint32_t osThreadFlagsSet(void*, uint32_t) { extern DummyRobot dummy; dummy.ApplyEmergencyBrake(); return 0; }
uint32_t osThreadFlagsWait(uint32_t, uint32_t, uint32_t) { return 0; }
static uint32_t tick = 0;
static std::function<void()> delayHook;
void osDelay(uint32_t amount) { tick += amount; if (delayHook) delayHook(); }
uint32_t HAL_GetTick() { return tick; }
static unsigned resets = 0;
void HAL_NVIC_SystemReset() { ++resets; }
TIM_HandleTypeDef htim2;

struct Output : StreamSink {
    std::string text;
    int process_bytes(const uint8_t* bytes, size_t size, size_t*) override { text.append(reinterpret_cast<const char*>(bytes), size); return 0; }
    size_t get_free_space() override { return 99999; }
};
Output usb, uart4, uart5;
StreamSink* usbStreamOutputPtr = &usb;
StreamSink* uart4StreamOutputPtr = &uart4;
StreamSink* uart5StreamOutputPtr = &uart5;
CAN_HandleTypeDef bus;
DummyRobot dummy(&bus);
RGB rgb;
DOF6Kinematic::DOF6Kinematic(float, float, float, float, float, float) {}
bool DOF6Kinematic::SolveFK(const Joint6D_t&, Pose6D_t&) { return true; }
bool DOF6Kinematic::SolveIK(const Pose6D_t&, const Joint6D_t&, IKSolves_t& result)
{
    for (auto& config : result.config) config = Joint6D_t(0, 0, 90, 0, 0, 0);
    return true;
}
CAN_context* get_can_ctx(CAN_HandleTypeDef* value) { static CAN_context ctx{value}; return &ctx; }
static bool frozen = false;
// 指定节点到达目标后仍回报 finished=0，模拟子板已停机、未在保持。
static int neverFinishNode = 0;
static int missingParameter = -1;
static bool failSave = false;
static unsigned disableCount = 0;
static unsigned brakeCount = 0;
static bool failEnableSend = false;
static bool stopOnDisableSend = false;
static bool failOffsetSend = false;
static bool currentFinishedWithoutContact = false;
static float handPosition = 0;
// 模拟手爪子板重启后整圈偏差：叠加到所有手爪位置反馈上。
static float handShift = 0;
// 最近一次发给手爪的指令与数值，用于检查动作完成后的保持方式。
static uint8_t lastHandCommand = 0;
static float lastHandValue = 0;
static int32_t gains[8][4] = {};
static float limits[8][3] = {};
static std::vector<float> j1Targets;
static std::vector<int> angleQueries;
bool CanSendMessage(CAN_context*, uint8_t* data, CAN_TxHeaderTypeDef* header)
{
    int node = header->StdId >> 7;
    uint8_t command = header->StdId & 127;
    if (command == 1 && failEnableSend) return false;
    if (command == 1 && !data[0] && stopOnDisableSend) {
        stopOnDisableSend = false;
        dummy.RequestEmergencyStop();
    }
    if (!dummy.CanTransmit(command, data)) return false;
    if (command == 0x15 && failOffsetSend) return false;
    if (command == 0x15 && node == 7) { handPosition = 0; handShift = 0; }
    if (command == 0x15 && node >= 1 && node <= 7) dummy.motorJ[node]->UpdateAngleCallback(0, true);
    if (command == 1 && !data[0]) ++disableCount;
    if (command == 4) ++brakeCount;
    if (command == 7 && node == 7) lastHandCommand = 7;
    if (command == 7 && node >= 1 && node <= 7) {
        auto* motor = dummy.motorJ[node];
        float turns;
        memcpy(&turns, data, 4);
        float target = turns / motor->reduction * 360 * (motor->inverseDirection ? -1 : 1);
        if (node == 1) j1Targets.push_back(target);
        if (!frozen) {
            float distance = target - motor->angle;
            float next = motor->angle + std::clamp(distance, -5.0f, 5.0f);
            float raw = next / 360 * motor->reduction * (motor->inverseDirection ? -1 : 1);
            motor->UpdateAngleCallback(raw, fabsf(target - next) < 0.1f && node != neverFinishNode, false);
        }
    }
    if (command == 3 && node == 7) {
        float current; memcpy(&current, data, 4);
        lastHandCommand = 3;
        lastHandValue = current;
        if (!currentFinishedWithoutContact) handPosition = current < 0 ? -5.0f : 0;
        dummy.hand2->UpdateAngleCallback(handPosition + handShift, true, !currentFinishedWithoutContact);
    }
    if (command == 0x23) {
        angleQueries.push_back(node);
        for (int n = node ? node : 1; n <= (node ? node : 7); ++n) {
            auto* motor = dummy.motorJ[n];
            motor->UpdateAngleCallback(motor->angle / 360 * motor->reduction * (motor->inverseDirection ? -1 : 1), motor->state == CtrlStepMotor::FINISH, motor->isStalled);
            motor->OnlineCallback();
        }
    }
    if (command >= 0x17 && command <= 0x1a && node) memcpy(&gains[node][command - 0x17], data, 4);
    if (command >= 0x12 && command <= 0x14 && node) {
        float value; memcpy(&value, data, 4);
        const int parameter = command == 0x14 ? 0 : command == 0x13 ? 1 : 2;
        limits[node][parameter] = value;
    }
    if (command >= 0x2c && command <= 0x2e && node) {
        float configured = limits[node][command - 0x2c];
        float applied = configured;
        memcpy(data, &configured, 4);
        memcpy(data + 4, &applied, 4);
        dummy.motorJ[node]->LimitCallback(command - 0x2c, configured, applied);
    }
    if (command >= 0x27 && command <= 0x2a && node && command != missingParameter)
        dummy.motorJ[node]->DceParamCallback(command, gains[node][command - 0x27]);
    if (command == 0x2b && node) dummy.motorJ[node]->ConfigSavedCallback(!failSave);
    dummy.UpdateJointAnglesCallback();
    return true;
}
bool ProcessAsciiCommand(uint32_t timeout);
static void Require(bool condition, const char* name) { if (!condition) throw std::runtime_error(name); }
static void Send(const std::string& command, Output& output = usb)
{
    OnUsbAsciiCmd(command.c_str(), command.size(), output);
}
static void RunOne() { dummy.commandHandler.ParseCommand(dummy.commandHandler.Pop(0)); }
static void Reset()
{
    delayHook = {};
    dummy.robotState = DummyRobot::STATE_NORMAL;
    dummy.commandHandler.ClearFifo();
    dummy.scheduledActions = 0;
    dummy.taskActive = false;
    dummy.pauseRequested = false;
    dummy.SetEnable(true);
    dummy.hand2->SetEnable(true);
    frozen = false;
    missingParameter = -1;
    failSave = false;
    usb.text.clear(); uart4.text.clear(); uart5.text.clear();
    j1Targets.clear();
}
int main()
{
    try {
        // 保留六轴、省略速度和科学计数法；拒绝截断、非有限值与多余字段。
        float parsedJoints[6] = {};
        float parsedSpeed = 5;
        Require(MotionParser::Parse("&+1.5,-2.5,9e1,0,0,0", parsedJoints, parsedSpeed) &&
                parsedJoints[0] == 1.5f && parsedJoints[1] == -2.5f &&
                parsedJoints[2] == 90 && parsedSpeed == 5, "parse_six_axes_with_default_speed");
        Require(MotionParser::Parse("@1,2,3,4,5,6,2e0", parsedJoints, parsedSpeed) &&
                parsedSpeed == 2, "parse_cartesian_explicit_speed");
        Require(MotionParser::Parse(">1,2,3,4,5,6,100", parsedJoints, parsedSpeed),
                "parse_tuning_speed_boundary");
        for (const char* command : {
            "&", "&1,2,3,4,5", "&1,,3,4,5,6", "&nan,2,3,4,5,6",
            "&inf,2,3,4,5,6", "&1e99,2,3,4,5,6", "&1,2,3,4,5,6,",
            "&1,2,3,4,5,6,0", "&1,2,3,4,5,6,-1", "&1,2,3,4,5,6,101",
            "&1,2,3,4,5,6,2junk", "&1,2,3,4,5,6,2,3", "!1,2,3,4,5,6"
        }) Require(!MotionParser::Parse(command, parsedJoints, parsedSpeed), "invalid_motion_syntax");
        float percent = 0;
        Require(MotionParser::ParsePercent("0", percent) && percent == 0 &&
                MotionParser::ParsePercent("100", percent) && percent == 100,
                "hand_percent_boundaries");
        Require(!MotionParser::ParsePercent("50junk", percent) &&
                !MotionParser::ParsePercent("nan", percent) &&
                !MotionParser::ParsePercent("101", percent), "invalid_hand_percent");
        InitAsciiCommands();
        EmergencyStopScanner scanner;
        auto scan = [&](const std::string& text) {
            return scanner.Feed(reinterpret_cast<const uint8_t*>(text.data()), text.size());
        };
        Require(!scan("!ST") && scan("OP\n"), "stop_scanner_handles_split_line");
        Require(!scan("!STOP_EXTRA\n") && !scan("!RGB_CUSTOM !STOP\n"), "stop_scanner_ignores_substrings");
        Require(!scan("T:bad !STOP\n") && !scan("T:2147483648 !STOP\n"), "stop_scanner_rejects_invalid_transaction");
        Require(scan("T:123 !stop\r\n"), "stop_scanner_accepts_wrapped_lowercase");
        uart4.channelType = StreamSink::CHANNEL_TYPE_UART4;
        uart5.channelType = StreamSink::CHANNEL_TYPE_UART5;
        Send("!HOME");
        Require(usb.text.find("not_enabled") != std::string::npos, "disabled_home");
        Reset();
        Send("T:11 &20,0,90,0,0,0,30");
        Send("T:12 &40,0,90,0,0,0,30");
        int phase = 0;
        delayHook = [&] {
            if (phase == 0 && dummy.IsMoving()) { phase = 1; Send("!STOP"); Send("!STOP"); }
            else if (phase == 1) {
                Require(dummy.IsEnabled() && dummy.commandHandler.GetSpace() == 15, "stop_keeps_queue_enable");
                Require(dummy.hasPendingResumeTarget, "stop_keeps_current_target");
                Send("!PAUSE");
                Require(dummy.robotState == DummyRobot::STATE_EMERGENCY_STOP, "pause_cannot_downgrade_stop");
                Send("!RGB_OFF");
                Require(usb.text.find("RGB_OFF Error: state=EMERGENCY_STOP") != std::string::npos, "stop_rejects_rgb");
                Send("#GETSPEED"); ProcessAsciiCommand(0);
                Require(usb.text.find("GetSpeed OK") != std::string::npos, "stop_allows_query");
                phase = 2; Send("!RESUME");
            }
        };
        RunOne();
        delayHook = {};
        Require(phase == 2 && dummy.IsHomed(), "auto_home_resumes_after_stop");
        Require(usb.text.find("Home OK") == std::string::npos, "automatic_home_is_silent");
        Require(usb.text.find("R:11 Move OK") != std::string::npos, "request_id_preserved");
        RunOne();
        Require(fabsf(dummy.currentJoints.a[0] - 40) < 0.5f, "remaining_queue_runs");

        Reset();
        Send("&50,0,90,0,0,0,30"); Send("&60,0,90,0,0,0,30");
        bool paused = false;
        bool pausePendingObserved = false;
        delayHook = [&] {
            if (!paused && dummy.IsMoving()) {
                paused = true;
                Send("!PAUSE");
                pausePendingObserved = dummy.robotState == DummyRobot::STATE_NORMAL &&
                    dummy.IsPausePending() && std::string(dummy.StateName()) == "PAUSE_PENDING";
            }
        };
        RunOne(); delayHook = {};
        Require(paused && pausePendingObserved && dummy.robotState == DummyRobot::STATE_PAUSED,
                "soft_pause_state_after_action");
        Require(fabsf(dummy.currentJoints.a[0] - 50) < 0.5f && dummy.commandHandler.GetSpace() == 15, "soft_pause_finishes_only_current");
        Send("!STOP"); Require(dummy.robotState == DummyRobot::STATE_EMERGENCY_STOP, "pause_escalates");
        Send("!RESUME"); RunOne();
        Require(fabsf(dummy.currentJoints.a[0] - 60) < 0.5f, "resume_next_command");

        Reset();
        handPosition = -5.0f;
        dummy.hand2->UpdateAngleCallback(handPosition, true, true);
        unsigned before = disableCount; bool intercepted = false;
        Send("!CLOSE");
        delayHook = [&] {
            if (!intercepted && dummy.IsMoving()) { intercepted = true; Send("!STOP"); }
            else if (intercepted && dummy.robotState == DummyRobot::STATE_EMERGENCY_STOP) {
                Require(disableCount == before && dummy.IsEnabled(), "close_stop_never_disables");
                Send("!RESUME");
            }
        };
        RunOne(); delayHook = {};
        Require(intercepted && handPosition >= 0 && !dummy.IsEnabled() && disableCount > before,
                "close_closes_hand_before_disable");
        before = brakeCount;
        Send("!STOP"); dummy.ApplyEmergencyBrake();
        Require(!dummy.IsEnabled() && !dummy.hand2->isEnabled() && brakeCount == before,
                "stop_does_not_reenable_closed_robot");
        Send("!RESUME");

        failEnableSend = true;
        Require(!dummy.SetEnable(true) && !dummy.IsEnabled() && !dummy.hand2->isEnabled(), "failed_enable_does_not_change_flags");
        failEnableSend = false;
        Reset();
        Require(dummy.Resting(), "prepare_disable_race");
        before = disableCount;
        stopOnDisableSend = true;
        Require(!dummy.Disable() && dummy.IsEnabled() && dummy.hand2->isEnabled() && disableCount == before,
                "stop_between_disable_check_and_send_keeps_enable");
        Send("!RESUME");

        Reset(); before = disableCount;
        tick += 300;
        Require(!dummy.Disable() && dummy.IsEnabled() && disableCount == before, "disable_requires_fresh_rest_feedback");
        Send("!HD_DIS"); RunOne();
        Require(dummy.IsEnabled() && !dummy.hand2->isEnabled(), "hand_disable_command");
        Send("!HD_EN"); RunOne();
        Require(dummy.IsEnabled() && dummy.hand2->isEnabled(), "hand_enable_command");

        Reset();
        Require(dummy.Homing(), "teach_requires_known_home");
        Send("!TEACH_ON"); RunOne();
        Require(dummy.robotState == DummyRobot::STATE_TEACHING && !dummy.IsEnabled() &&
                !dummy.hand2->isEnabled() && usb.text.find("TeachOn OK STATE:TEACHING") != std::string::npos,
                "teach_enters_disabled_feedback_state");
        usb.text.clear();
        Send("#GETJPOS"); ProcessAsciiCommand(0);
        Require(usb.text.find("GetJPos OK") != std::string::npos, "teach_reads_fresh_joint_position");
        usb.text.clear();
        Send("&10,0,90,0,0,0,10");
        Require(usb.text.find("state=TEACHING") != std::string::npos, "teach_blocks_motion");
        usb.text.clear();
        Send("!PAUSE");
        Require(usb.text.find("Pause Error: state=TEACHING") != std::string::npos, "teach_blocks_pause");
        Send("!STOP"); Send("!RESUME");
        Require(dummy.robotState == DummyRobot::STATE_TEACHING && !dummy.IsEnabled(), "teach_stop_resume_keeps_teach_state");
        Send("!TEACH_OFF"); RunOne();
        Require(dummy.robotState == DummyRobot::STATE_NORMAL && dummy.IsEnabled() &&
                dummy.hand2->isEnabled() && usb.text.find("TeachOff OK STATE:NORMAL") != std::string::npos,
                "teach_exit_syncs_and_reenables");

        Send("#SETPID 7 101 202 303 404"); ProcessAsciiCommand(0);
        Require(usb.text.find("SetPid OK") != std::string::npos && gains[7][0] == 101 && gains[7][1] == 404 && gains[7][2] == 202 && gains[7][3] == 303, "pidv_all_order_and_hand");
        Send("#SETLIMIT 5 12 8 1.2"); ProcessAsciiCommand(0);
        Require(usb.text.find("SetLimit OK node=5") != std::string::npos &&
                fabsf(dummy.motorJ[5]->limits[0] - 12) < 0.001f &&
                fabsf(dummy.motorJ[5]->limits[1] - 8) < 0.001f &&
                fabsf(dummy.motorJ[5]->limits[2] - 1.2f) < 0.001f,
                "motion_limit_group_save_and_readback");
        Send("#GETLIMIT 5 SPEED"); ProcessAsciiCommand(0);
        Require(usb.text.find("LIMIT NODE:5 SPEED:8") != std::string::npos, "motion_limit_query");
        Send("#SETPID 1 kv 99"); ProcessAsciiCommand(0);
        Require(gains[1][1] == 99, "pidv_single");
        missingParameter = 0x29;
        usb.text.clear(); Send("#GETPID 7"); ProcessAsciiCommand(0);
        Require(usb.text.find("J7  NL:") != std::string::npos && usb.text.find("KI:") == std::string::npos, "missing_pid_not_reported_from_cache");
        missingParameter = -1;
        // #OFFSET_J all 会作废手爪标定（写 REF Flash）：使能时拒绝，失能后执行。
        Send("#OFFSET_J all"); ProcessAsciiCommand(0);
        Require(usb.text.find("OffsetJ Error: disable_first") != std::string::npos, "offset_all_requires_disable");
        Send("!CLOSE"); RunOne();
        Require(!dummy.IsEnabled(), "offset_test_disabled");
        unsigned priorResets = resets;
        Send("#OFFSET_J all"); ProcessAsciiCommand(0);
        Require(resets == priorResets + 1, "offset_all_reboots_after_save");
        failSave = true;
        Send("#OFFSET_J all"); ProcessAsciiCommand(0);
        Require(resets == priorResets + 1, "offset_save_failure_never_reboots");
        failSave = false;
        failOffsetSend = true;
        Send("#OFFSET_J all"); ProcessAsciiCommand(0);
        Require(resets == priorResets + 1 && usb.text.find("send_failed") != std::string::npos,
                "offset_send_failure_never_reboots");
        failOffsetSend = false;

        bool stoppedDuringSave = false;
        delayHook = [&] {
            if (!stoppedDuringSave) { stoppedDuringSave = true; Send("!STOP"); }
        };
        Send("#OFFSET_J all"); ProcessAsciiCommand(0); delayHook = {};
        Require(stoppedDuringSave && resets == priorResets + 1 && !dummy.IsEnabled(),
                "stop_during_offset_prevents_reboot");
        Send("!RESUME");

        Reset();
        dummy.InvalidateHome();
        Send("&50,0,90,0,0,0,30");
        bool pausedDuringHome = false;
        delayHook = [&] {
            if (!pausedDuringHome && dummy.IsMoving()) { pausedDuringHome = true; Send("!PAUSE"); }
        };
        RunOne(); delayHook = {};
        Require(pausedDuringHome && fabsf(dummy.currentJoints.a[0] - 50) < 0.5f &&
                dummy.robotState == DummyRobot::STATE_PAUSED, "pause_finishes_action_including_auto_home");
        Send("!RESUME");

        Reset();
        Require(dummy.Homing(), "prepare_interrupted_target");
        Send("&70,0,90,0,0,0,30");
        bool stoppedAtTarget = false;
        delayHook = [&] {
            if (!stoppedAtTarget && dummy.IsMoving()) { stoppedAtTarget = true; Send("!STOP"); }
            else if (dummy.robotState == DummyRobot::STATE_EMERGENCY_STOP) Send("!RESUME");
        };
        RunOne(); delayHook = {};
        Require(stoppedAtTarget && fabsf(dummy.currentJoints.a[0] - 70) < 0.5f,
                "stop_resumes_actual_user_target");

        Reset();
        currentFinishedWithoutContact = false;
        Send("!HD_O");
        bool stoppedHand = false;
        delayHook = [&] {
            if (!dummy.IsMoving() && dummy.hand2->isStalled && !stoppedHand) {
                stoppedHand = true; Send("!STOP");
            } else if (dummy.robotState == DummyRobot::STATE_EMERGENCY_STOP) Send("!RESUME");
        };
        RunOne(); delayHook = {};
        Require(stoppedHand && dummy.IsEnabled() && usb.text.find("HD_O OK") != std::string::npos,
                "hand_action_resumes_without_disabling");

        // 手爪标定：整机使能时拒绝；失能后只使能手爪完成标定，结束时失能手爪再写 Flash。
        Reset();
        Send("!HD_ZERO");
        Require(usb.text.find("HD_ZERO Error: disable_first") != std::string::npos &&
                dummy.commandHandler.GetSpace() == 16, "hand_calibration_requires_disable");
        Send("!CLOSE"); RunOne();
        before = disableCount;
        int flashWrites = eepromCommitCount;
        Send("!HD_ZERO"); RunOne();
        // 两次失能：标定前先失能以清除子板可能残留的锁存，标定结束再失能。
        Require(!dummy.IsEnabled() && !dummy.hand2->isEnabled() && disableCount == before + 2 &&
                eepromCommitCount == flashWrites + 2 &&
                usb.text.find("HD_ZERO OK MIN:") != std::string::npos, "hand_calibration_while_disabled");
        const float savedClosed = dummy.hand2->ClosedAngle;
        const float savedOpened = dummy.hand2->OpenedAngle;
        dummy.hand2->ClosedAngle = 12;
        dummy.hand2->OpenedAngle = 34;
        dummy.LoadHandCalibrationFromEEPROM();
        Require(dummy.IsHandCalibrationValid() && fabsf(dummy.hand2->ClosedAngle - savedClosed) < 0.01f &&
                fabsf(dummy.hand2->OpenedAngle - savedOpened) < 0.01f,
                "hand_calibration_restores_from_eeprom");

        Reset();
        currentFinishedWithoutContact = true;
        Send("!HD_O");
        const uint32_t handResumeBaseline = tick;
        bool handStoppedNearTimeout = false;
        delayHook = [&] {
            if (!handStoppedNearTimeout && tick - handResumeBaseline >= 9800) {
                handStoppedNearTimeout = true;
                Send("!STOP");
                currentFinishedWithoutContact = false;
                Send("!RESUME");
            }
        };
        RunOne();
        delayHook = {};
        Require(handStoppedNearTimeout && dummy.robotState == DummyRobot::STATE_NORMAL &&
                usb.text.find("HD_O OK") != std::string::npos,
                "hand_resume_resets_timeout");

        Reset();
        Send("!CALIBRATION"); RunOne();
        Require(dummy.IsEnabled() && usb.text.find("Calibration OK") != std::string::npos,
                "arm_calibration_uses_resumable_motion");
        for (int n = 0; n < 6; ++n)
            Require(fabsf(dummy.currentJoints.a[n] - dummy.REST_POSE.a[n]) < 0.5f, "calibration_finishes_at_rest");

        Reset();
        currentFinishedWithoutContact = true;
        Send("!HD_C"); RunOne();
        Require(dummy.robotState == DummyRobot::STATE_EMERGENCY_STOP &&
                usb.text.find("HD_C OK") == std::string::npos, "current_settled_is_not_grip_complete");
        Require(usb.text.find("reason=hand_contact_not_reported node=7") != std::string::npos,
                "hand_timeout_reports_missing_contact");
        Send("#STATUS"); ProcessAsciiCommand(0);
        Require(usb.text.find("FAULT:hand_contact_not_reported NODE:7") != std::string::npos,
                "fault_snapshot_query_allowed_during_stop");
        currentFinishedWithoutContact = false;

        Reset();
        currentFinishedWithoutContact = true;
        bool stoppedAtHandDeadline = false;
        uint32_t handDeadlineStart = 0;
        delayHook = [&] {
            if (!dummy.IsMoving() && dummy.hand2->state == CtrlStepMotor::FINISH) {
                if (!handDeadlineStart) handDeadlineStart = tick - 20;
                if (!stoppedAtHandDeadline && tick - handDeadlineStart >= 10000) {
                    stoppedAtHandDeadline = true;
                    Send("!STOP");
                    currentFinishedWithoutContact = false;
                    Send("!RESUME");
                }
            }
        };
        Send("!HD_O"); RunOne();
        delayHook = {};
        currentFinishedWithoutContact = false;
        Require(stoppedAtHandDeadline && dummy.robotState == DummyRobot::STATE_NORMAL &&
                usb.text.find("HD_O OK") != std::string::npos,
                "stop_on_hand_deadline_does_not_fail_resumed_task");

        Reset();
        angleQueries.clear();
        for (int n = 0; n < 14; ++n) dummy.PollJointAngle();
        for (int n = 0; n < 14; ++n)
            Require(angleQueries[n] == n % 7 + 1, "idle_feedback_round_robin_includes_hand");
        angleQueries.clear();
        dummy.UpdateJointAngles();
        Require(angleQueries == std::vector<int>({1, 2, 3, 4, 5, 6}), "joint_query_is_addressed");
        Require(!dummy.TryMotionFault("stale_timeout", 7, 0, dummy.stopEpoch - 1) &&
                dummy.robotState == DummyRobot::STATE_NORMAL, "stale_epoch_cannot_estop");

        Reset();
        auto sequence = dummy.motorJ[1]->angleSequence;
        dummy.motorJ[1]->UpdateAngleCallback(NAN, true);
        Require(dummy.motorJ[1]->angleSequence == sequence, "nonfinite_feedback_rejected");
        for (int mode = 0; mode <= 11; ++mode) rgb.Run(static_cast<RGB::Rgb_style_t>(mode));
        dummy.NotifyWorkDone();
        for (int i = 0; i < 170; ++i) dummy.AutoModeIdleTick(30);
        Require(rgb.autoSubState == RGB::AUTO_STANDBY, "complete_light_returns_to_standby");

        Reset(); frozen = true; before = disableCount;
        Send("!CLOSE"); RunOne();
        Require(disableCount == before && dummy.IsEnabled() && dummy.robotState == DummyRobot::STATE_EMERGENCY_STOP, "close_feedback_timeout_never_disables");

        Reset();
        Send("#GETSPEED"); ProcessAsciiCommand(0);
        Send("!RGB_MODE 9"); ProcessAsciiCommand(0);
        Require(j1Targets.empty(), "query_and_rgb_do_not_home");
        Send("&nan,0,90,0,0,0,30");
        Send("!HD_POS 101");
        Require(dummy.commandHandler.GetSpace() == 16 && j1Targets.empty(), "invalid_action_never_homes");

        Reset();
        const std::string usbPart = "#GET";
        const std::string uartLine = "#GETSPEED\n";
        const std::string usbTail = "SPEED\n";
        ASCII_protocol_parse_stream(reinterpret_cast<const uint8_t*>(usbPart.data()), usbPart.size(), usb);
        ASCII_protocol_parse_stream(reinterpret_cast<const uint8_t*>(uartLine.data()), uartLine.size(), uart4);
        ASCII_protocol_parse_stream(reinterpret_cast<const uint8_t*>(usbTail.data()), usbTail.size(), usb);
        ProcessAsciiCommand(0); ProcessAsciiCommand(0);
        Require(usb.text.find("GetSpeed OK") != std::string::npos && uart4.text.find("GetSpeed OK") != std::string::npos, "split_channels_are_independent");
        // 中断状态必须由调用方继承；目标替换、排队及拒绝路径都不能遗留关中断。
        Reset();
        dummy.SetCommandMode(2);
        for (uint32_t initialMask : {0u, 1u}) {
            __set_PRIMASK(initialMask);
            dummy.taskActive = true;
            Require(dummy.commandHandler.Push("&5,0,90,0,0,0,2") == 0xfa,
                    "active_mode2_replaces_target");
            Require(__get_PRIMASK() == initialMask, "target_replacement_restores_primask");
            Require(dummy.commandHandler.GetSpace() == 16 && dummy.scheduledActions == 0,
                    "replacement_does_not_enqueue");
            dummy.taskActive = false;
            Require(dummy.commandHandler.Push("!HOME") == 15, "idle_action_enqueues");
            Require(__get_PRIMASK() == initialMask, "enqueue_restores_primask");
            dummy.commandHandler.ClearFifo();
            Require(__get_PRIMASK() == initialMask, "clear_queue_restores_primask");
            dummy.maintenanceActive = true;
            Require(dummy.commandHandler.Push("!HOME") == 0xfc, "maintenance_rejects_action");
            Require(__get_PRIMASK() == initialMask, "rejection_restores_primask");
            dummy.maintenanceActive = false;
            for (int i = 0; i < 16; ++i) dummy.commandHandler.Push("!HOME");
            Require(dummy.commandHandler.Push("!HOME") == 0xff, "full_queue_rejects_action");
            Require(__get_PRIMASK() == initialMask && dummy.scheduledActions == 16,
                    "full_queue_restores_primask_and_count");
            dummy.commandHandler.ClearFifo();
        }
        __set_PRIMASK(0);

        // 绕过协议入口的目标替换也必须完整校验，不能截取前六项后误受理。
        Reset();
        dummy.SetCommandMode(2);
        dummy.taskActive = true;
        const float previousTarget = dummy.targetJoints.a[0];
        for (const char* command : {
            "&5,0,90,0,0,0,2junk", "&5,0,90,0,0,0,0",
            "&5,0,90,0,0,0,101", "&5,0,90,0,0,0,2,3",
            "&5,0,90,0,0,0,", "&5,0,90,0,0,0,nan"
        }) {
            Require(dummy.commandHandler.Push(command) == 0xfb, "invalid_replacement_rejected");
            Require(dummy.targetJoints.a[0] == previousTarget &&
                    dummy.commandHandler.GetSpace() == 16 && __get_PRIMASK() == 0,
                    "invalid_replacement_has_no_side_effect");
        }
        dummy.taskActive = false;

        Reset();
        Require(dummy.Homing(), "prepare_target_replacement_motion");
        Send("&70,0,90,0,0,0,2");
        bool replacedTarget = false;
        delayHook = [&] {
            if (!replacedTarget && dummy.IsMoving()) {
                replacedTarget = true;
                Send("&10,0,90,0,0,0,2");
                Require(__get_PRIMASK() == 0, "inflight_replacement_keeps_interrupts_enabled");
            }
        };
        RunOne(); delayHook = {};
        Require(replacedTarget && fabsf(dummy.currentJoints.a[0] - 10) < 0.5f &&
                dummy.robotState == DummyRobot::STATE_NORMAL && dummy.scheduledActions == 0,
                "replaced_target_completes_without_extra_queue");
        Send("#STATUS"); ProcessAsciiCommand(0);
        Require(usb.text.find("STATE:NORMAL") != std::string::npos,
                "query_works_after_target_replacement");

        // 关节到达目标但子板不报 finished：1.5 秒后以 arm_joint_not_holding 急停，不再等 60 秒超时。
        Reset();
        neverFinishNode = 2;
        uint32_t notHoldingStart = tick;
        Send("!HOME"); RunOne();
        neverFinishNode = 0;
        Require(usb.text.find("reason=arm_joint_not_holding node=2") != std::string::npos &&
                dummy.robotState == DummyRobot::STATE_EMERGENCY_STOP && tick - notHoldingStart < 10000,
                "joint_not_holding_fails_fast");

        // 空闲保持监视：全部关节 finished 时不误报；任务执行中不介入；空闲时持续 1 秒不报 finished 即急停。
        Reset();
        Send("!HOME"); RunOne();
        Require(usb.text.find("Home OK") != std::string::npos, "home_completes_before_idle_monitor");
        for (int n = 0; n < 400; ++n) { tick += 5; dummy.PollJointAngle(); dummy.MonitorIdleHolding(); }
        Require(dummy.robotState == DummyRobot::STATE_NORMAL, "idle_monitor_no_false_fault");
        dummy.motorJ[3]->state = CtrlStepMotor::RUNNING;
        dummy.taskActive = true;
        for (int n = 0; n < 400; ++n) { tick += 5; dummy.PollJointAngle(); dummy.MonitorIdleHolding(); }
        Require(dummy.robotState == DummyRobot::STATE_NORMAL, "idle_monitor_ignores_active_task");
        dummy.taskActive = false;
        for (int n = 0; n < 150; ++n) { tick += 5; dummy.PollJointAngle(); dummy.MonitorIdleHolding(); }
        Require(dummy.robotState == DummyRobot::STATE_NORMAL, "idle_monitor_waits_one_second");
        for (int n = 0; n < 100; ++n) { tick += 5; dummy.PollJointAngle(); dummy.MonitorIdleHolding(); }
        Require(dummy.robotState == DummyRobot::STATE_EMERGENCY_STOP &&
                std::string(dummy.motionFault.reason) == "arm_idle_joint_not_holding" &&
                dummy.motionFault.node == 3, "idle_monitor_reports_joint_not_holding");
        Reset();

        // CLOSE 闭合手爪时手爪故障触发急停：直接返回 Close Error，不在恢复后无限重试，也不失能。
        Reset();
        currentFinishedWithoutContact = true;
        before = disableCount;
        unsigned closeResumes = 0;
        delayHook = [&] {
            if (dummy.robotState == DummyRobot::STATE_EMERGENCY_STOP && closeResumes < 3) {
                ++closeResumes;
                Send("!RESUME");
            }
        };
        Send("!CLOSE"); RunOne();
        delayHook = {};
        currentFinishedWithoutContact = false;
        Require(usb.text.find("Close Error: task_failed") != std::string::npos &&
                usb.text.find("reason=hand_contact_not_reported") != std::string::npos &&
                disableCount == before && dummy.IsEnabled() && closeResumes <= 1,
                "close_hand_fault_fails_without_retry");
        Send("!RESUME");

        // CLOSE 失能后，排在其后的 RESET 失败原因应为 not_enabled，而不是 none。
        Reset();
        Send("!CLOSE");
        Send("!RESET");
        RunOne(); RunOne();
        Require(usb.text.find("Close OK") != std::string::npos &&
                usb.text.find("Reset Error: task_failed state=NORMAL reason=not_enabled") != std::string::npos &&
                std::string(dummy.motionFault.reason) == "none",
                "queued_action_after_close_reports_not_enabled");
        Reset();

        // 手爪张合完成后用小电流保持，不再发送位置保持。
        Reset();
        Send("!HD_C"); RunOne();
        Require(usb.text.find("HD_C OK") != std::string::npos && lastHandCommand == 3 &&
                lastHandValue > 0.69f && lastHandValue < 0.71f, "hand_close_holds_with_grip_current");
        Send("!HD_O"); RunOne();
        Require(usb.text.find("HD_O OK") != std::string::npos && lastHandCommand == 3 &&
                lastHandValue < -0.19f && lastHandValue > -0.21f, "hand_open_holds_with_small_current");

        // 子板锁存上报：使能 50 ms 后收到的锁存状态才触发急停；只上报一次，重新使能后恢复监视。
        Reset();
        dummy.motorJ[3]->StatusFlagsCallback(0x3F);   // 旧固件残留字节：无 0xA 标记，忽略
        Require(!dummy.motorJ[3]->safetyLatched, "status_flags_ignore_old_firmware");
        dummy.motorJ[3]->StatusFlagsCallback(0xA1);
        for (int n = 0; n < 7; ++n) dummy.PollJointAngle();
        dummy.MonitorSafetyLatch();
        Require(dummy.robotState == DummyRobot::STATE_NORMAL, "latch_before_enable_window_ignored");
        tick += 100;
        for (int n = 0; n < 7; ++n) dummy.PollJointAngle();
        dummy.MonitorSafetyLatch();
        Require(dummy.robotState == DummyRobot::STATE_EMERGENCY_STOP &&
                std::string(dummy.motionFault.reason) == "node_safety_latched" && dummy.motionFault.node == 3,
                "latched_joint_triggers_estop");
        // !RESUME 后锁存节点被直接失能再使能清除，不再急停，也不需要 !START。
        before = disableCount;
        Send("!RESUME");
        dummy.MonitorSafetyLatch();
        Require(dummy.robotState == DummyRobot::STATE_NORMAL && disableCount == before + 1 &&
                dummy.IsEnabled(), "resume_clears_latched_node");
        // !RESUME 同时清空故障快照，#STATUS 不再显示上一次的故障。
        usb.text.clear();
        Send("#STATUS"); ProcessAsciiCommand(0);
        Require(usb.text.find("FAULT:none NODE:0") != std::string::npos &&
                std::string(dummy.motionFault.reason) == "none", "resume_clears_fault_snapshot");
        dummy.motorJ[3]->StatusFlagsCallback(0xA0);
        // 清除窗口过后再次锁存，仍按故障急停。
        dummy.motorJ[3]->StatusFlagsCallback(0xA1);
        tick += 600;
        for (int n = 0; n < 7; ++n) dummy.PollJointAngle();
        dummy.MonitorSafetyLatch();
        Require(dummy.robotState == DummyRobot::STATE_EMERGENCY_STOP, "latch_after_window_triggers_estop");
        dummy.motorJ[3]->StatusFlagsCallback(0xA0);
        Send("!RESUME");

        // 手爪锁存：手爪使能时同样急停。
        Reset();
        dummy.hand2->StatusFlagsCallback(0xA1);
        tick += 600;   // 越过上一用例 !RESUME 留下的锁存清除窗口
        for (int n = 0; n < 7; ++n) dummy.PollJointAngle();
        dummy.MonitorSafetyLatch();
        Require(dummy.robotState == DummyRobot::STATE_EMERGENCY_STOP && dummy.motionFault.node == 7,
                "latched_hand_triggers_estop");
        Send("!RESUME");
        dummy.hand2->StatusFlagsCallback(0xA0);

        // 手爪重启后未重新定位：HD_POS 拒绝；HD_O 到张开限位后按行程平移标定角度并恢复 HD_POS。
        Reset();
        Require(dummy.IsHandCalibrationValid(), "hand_calibrated_for_reference_test");
        const float stroke = dummy.hand2->OpenedAngle - dummy.hand2->ClosedAngle;
        const float openedBefore = dummy.hand2->OpenedAngle;
        dummy.hand2->StatusFlagsCallback(0xA2);
        Send("!HD_POS 50"); RunOne();
        Require(usb.text.find("reason=hand_reference_required") != std::string::npos,
                "hand_position_requires_reference");
        Send("!RESUME");
        handShift = 1;   // 子板重启后读数差一整圈电机
        dummy.hand2->StatusFlagsCallback(0xA0);
        Send("!HD_O"); RunOne();
        Require(usb.text.find("HD_O OK") != std::string::npos &&
                fabsf(dummy.hand2->OpenedAngle - (openedBefore + 45)) < 0.1f &&
                fabsf(dummy.hand2->OpenedAngle - dummy.hand2->ClosedAngle - stroke) < 0.01f,
                "hand_open_rereferences_calibration");
        dummy.hand2->ClosedAngle = 0; dummy.hand2->OpenedAngle = 1;
        dummy.LoadHandCalibrationFromEEPROM();
        Require(fabsf(dummy.hand2->OpenedAngle - openedBefore) < 0.01f, "hand_rereference_not_written_to_flash");
        handShift = 0;
        Reset();

        // 写 REF Flash 的命令只允许在整机失能时执行，失能时立即写入。
        Reset();
        int commits = eepromCommitCount;
        Send("!RGB_MODE 3"); ProcessAsciiCommand(0);
        Send("!RGB_CUSTOM 1 2 3"); ProcessAsciiCommand(0);
        Send("#OFFSET_J 7"); ProcessAsciiCommand(0);
        Require(usb.text.find("RGB_MODE Error: disable_first") != std::string::npos &&
                usb.text.find("RGB_CUSTOM Error: disable_first") != std::string::npos &&
                usb.text.find("OffsetJ Error: disable_first") != std::string::npos &&
                eepromCommitCount == commits && dummy.IsHandCalibrationValid(), "ref_flash_write_requires_disable");
        Send("#OFFSET_J 3"); ProcessAsciiCommand(0);
        Require(usb.text.find("OffsetJ OK saved") != std::string::npos && eepromCommitCount == commits,
                "joint_offset_allowed_while_enabled");
        Send("!CLOSE"); RunOne();
        Send("!RGB_MODE 11"); ProcessAsciiCommand(0);
        Require(usb.text.find("RGB_MODE OK mode=11") != std::string::npos && eepromCommitCount == commits + 1,
                "ref_flash_written_immediately_when_disabled");
        Reset();

        // !DISABLE 已从固件移除：按未知命令回复 bad_args，不发送失能，不改变使能状态。
        before = disableCount;
        Send("!DISABLE"); ProcessAsciiCommand(0);
        Require(usb.text.find("Error: bad_args") != std::string::npos && disableCount == before &&
                dummy.IsEnabled() && dummy.robotState == DummyRobot::STATE_NORMAL,
                "removed_disable_command_is_rejected");
        std::cout << "firmware runtime scenarios passed\n";
        return 0;
    } catch (const std::exception& error) {
        std::cerr << "FAILED: " << error.what() << '\n';
        return 1;
    }
}
