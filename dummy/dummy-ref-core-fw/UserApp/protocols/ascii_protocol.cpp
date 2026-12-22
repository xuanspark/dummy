#include "common_inc.h"
#include "runtime_failure.hpp"
#include "ascii_processor.hpp"
#include "fixed_format.hpp"
#include "motion_parser.hpp"
#include <cctype>
#include <cmath>
#include <cstring>
#include <cstdlib>
#include <cerrno>

extern DummyRobot dummy;
extern RGB rgb;

namespace {
struct Message {
    char text[128];
    uint8_t channel;
    uint32_t request;
};
osMessageQueueId_t maintenanceQueue;

StreamSink& Output(uint8_t channel)
{
    if (channel == StreamSink::CHANNEL_TYPE_USB) return *usbStreamOutputPtr;
    if (channel == StreamSink::CHANNEL_TYPE_UART5) return *uart5StreamOutputPtr;
    return *uart4StreamOutputPtr;
}
bool Is(const char* command, const char* token)
{
    size_t size = strlen(token);
    return strncmp(command, token, size) == 0 && (command[size] == 0 || command[size] == ' ' || command[size] == '\t');
}
const char* Tag(const char* command)
{
    if (strchr("&@>", command[0])) return "Move";
    struct Entry { const char* command; const char* tag; };
    static const Entry entries[] = {
        {"!START", "Started"}, {"!TEACH_ON", "TeachOn"}, {"!TEACH_OFF", "TeachOff"},
        {"!TEACH_DRAG", "TeachDrag"}, {"!TEACH_EDIT", "TeachEdit"}, {"#TEACH_POINT", "TeachPoint"},
        {"!HOME", "Home"}, {"!RESET", "Reset"}, {"!CLOSE", "Close"},
        {"!HD_O", "HD_O"}, {"!HD_C", "HD_C"}, {"!HD_POS", "HD_POS"}, {"!HD_ZERO", "HD_ZERO"},
        {"!HD_EN", "HD_EN"}, {"!HD_DIS", "HD_DIS"}, {"!DISABLE", "Disable"}, {"!HD_I", "HD_I"},
        {"!RGB_ON", "RGB_ON"}, {"!RGB_OFF", "RGB_OFF"}, {"!RGB_MODE", "RGB_MODE"}, {"!RGB_CUSTOM", "RGB_CUSTOM"},
        {"#GETJPOS", "GetJPos"}, {"#GETLPOS", "GetLPos"}, {"#GETSPEED", "GetSpeed"},
        {"#STATUS", "Status"}, {"#ONLINE", "Online"}, {"#GET_DCE", "GetDce"},
        {"#GETPID", "GetPid"}, {"GETPID", "GetPid"}, {"#SETPID", "SetPid"}, {"SETPID", "SetPid"},
        {"#GETLIMIT", "GetLimit"}, {"#SETLIMIT", "SetLimit"}, {"#GETCMDMODE", "GetCmdMode"},
        {"#SET_DCE_KP", "SetDceKp"}, {"#SET_DCE_KI", "SetDceKi"}, {"#SET_DCE_KD", "SetDceKd"}, {"#SET_DCE_KV", "SetDceKv"},
        {"#OFFSET_J", "OffsetJ"}, {"#CMDMODE", "CmdMode"}, {"#REBOOT", "Reboot"},
        {"#ACC_J", "AccJ"}, {"#SPEED_J", "SpeedJ"}, {"#I_LIMIT_J", "ILimitJ"}, {"!CALIBRATION", "Calibration"},
    };
    for (const auto& entry : entries) if (Is(command, entry.command)) return entry.tag;
    return "Command";
}
bool Query(const char* command)
{
    return Is(command, "#TEACH_POINT") || Is(command, "#GETJPOS") || Is(command, "#GETLPOS") || Is(command, "#GETSPEED") ||
        Is(command, "#STATUS") || Is(command, "#ONLINE") || Is(command, "#GET_DCE") ||
        Is(command, "#GETPID") || Is(command, "GETPID") || Is(command, "#GETLIMIT") || Is(command, "#GETCMDMODE");
}
bool Action(const char* command)
{
    return strchr("&@>", command[0]) || Is(command, "!START") ||
        Is(command, "!TEACH_ON") || Is(command, "!TEACH_OFF") || Is(command, "!HOME") ||
        Is(command, "!TEACH_DRAG") || Is(command, "!TEACH_EDIT") ||
        Is(command, "!RESET") || Is(command, "!CLOSE") || Is(command, "!HD_O") ||
        Is(command, "!HD_C") || Is(command, "!HD_POS") || Is(command, "!HD_ZERO") ||
        Is(command, "!HD_EN") || Is(command, "!HD_DIS") || Is(command, "!DISABLE") || Is(command, "!CALIBRATION");
}
bool Unsigned(const char* token, uint32_t& value)
{
    if (!token[0]) return false;
    for (const char* p = token; *p; ++p) if (*p < '0' || *p > '9') return false;
    errno = 0;
    char* end;
    unsigned long parsed = strtoul(token, &end, 10);
    if (errno || *end || parsed > 2147483647ul) return false;
    value = parsed;
    return true;
}
bool Number(const char* token, float& value)
{
    if (!token[0]) return false;
    char* end;
    value = strtof(token, &end);
    uint32_t bits; memcpy(&bits, &value, 4);
    return !*end && (bits & 0x7f800000u) != 0x7f800000u;
}
int Tokens(char* text, char* tokens[], int maximum)
{
    int count = 0;
    char* save = nullptr;
    for (char* token = strtok_r(text, " \t", &save); token; token = strtok_r(nullptr, " \t", &save)) {
        if (count == maximum) return -1;
        tokens[count++] = token;
    }
    return count;
}
bool ValidAction(const char* command)
{
    if (strchr("&@>", command[0])) {
        float values[6] = {};
        float speed = dummy.GetJointSpeed();
        int action, amount;
        if (!MotionParser::Parse(command, values, speed, &action, &amount)) return false;
        if (command[0] != '@') {
            for (int n = 1; n <= 6; ++n)
                if (values[n - 1] < dummy.motorJ[n]->angleLimitMin || values[n - 1] > dummy.motorJ[n]->angleLimitMax) return false;
        }
        return true;
    }
    if (Is(command, "!HD_POS")) {
        char text[128]; strcpy(text, command);
        char* tokens[3];
        uint32_t percent;
        return Tokens(text, tokens, 3) == 2 && Unsigned(tokens[1], percent) && percent <= 100;
    }
    return !strchr(command, ' ') && !strchr(command, '\t');
}
int Parameter(const char* text)
{
    char key[4] = {};
    size_t size = strlen(text);
    if (size > 2) return -1;
    for (size_t i = 0; i < size; ++i) key[i] = toupper(static_cast<unsigned char>(text[i]));
    if (!strcmp(key, "KP") || !strcmp(key, "P")) return 0;
    if (!strcmp(key, "KI") || !strcmp(key, "I")) return 1;
    if (!strcmp(key, "KD") || !strcmp(key, "D")) return 2;
    if (!strcmp(key, "KV") || !strcmp(key, "V")) return 3;
    return -1;
}
const char* const parameterNames[] = {"KP", "KI", "KD", "KV"};
const uint8_t parameterMasks[] = {1, 4, 8, 2};
void SetParameter(CtrlStepMotor* motor, int parameter, int32_t value)
{
    switch (parameter) {
        case 0: motor->SetDceKp(value); break;
        case 1: motor->SetDceKi(value); break;
        case 2: motor->SetDceKd(value); break;
        case 3: motor->SetDceKv(value); break;
    }
}
int32_t Value(CtrlStepMotor* motor, int parameter)
{
    switch (parameter) {
        case 0: return motor->dceKp;
        case 1: return motor->dceKi;
        case 2: return motor->dceKd;
        default: return motor->dceKv;
    }
}
uint8_t ReadParameters(CtrlStepMotor* motor, int parameter)
{
    if (parameter < 0) motor->QueryDceAll();
    else {
        switch (parameter) {
            case 0: motor->QueryDceKp(); break;
            case 1: motor->QueryDceKi(); break;
            case 2: motor->QueryDceKd(); break;
            case 3: motor->QueryDceKv(); break;
        }
    }
    uint8_t expected = parameter < 0 ? 15 : parameterMasks[parameter];
    for (int wait = 0; wait < 50; ++wait) {
        if ((motor->dceReceivedMask & expected) == expected) break;
        osDelay(10);
    }
    return motor->dceReceivedMask & expected;
}
bool Saved(CtrlStepMotor* motor)
{
    for (int attempt = 0; attempt < 20 && dummy.robotState == DummyRobot::STATE_NORMAL; ++attempt) {
        motor->QueryConfigSaved();
        for (int wait = 0; wait < 10 && !motor->configQueryDone; ++wait) osDelay(5);
        if (motor->configQueryDone && motor->configSaved) return true;
        osDelay(10);
    }
    return false;
}
const char* const limitNames[] = {"ACC", "SPEED", "CURRENT"};
int LimitParameter(const char* text)
{
    char key[16] = {};
    if (strlen(text) >= sizeof(key)) return -1;
    for (size_t i = 0; text[i]; ++i) key[i] = toupper(static_cast<unsigned char>(text[i]));
    for (int p = 0; p < 3; ++p) if (!strcmp(key, limitNames[p])) return p;
    if (!strcmp(key, "I_LIMIT")) return 2;
    return -1;
}
bool ValidLimit(uint32_t node, int parameter, float value)
{
    const float minimum[] = {1.0f / 51200.0f, 0, 0.001f};
    const float maximum[] = {1000, 30, 0};
    if (parameter < 0 || parameter >= 3) return false;
    const float currentMaximum = node <= 3 ? 2.0f : 1.2f;
    if (parameter == 2) return value >= minimum[parameter] && value <= currentMaximum;
    return value >= minimum[parameter] && value <= maximum[parameter];
}
bool ValidPidValue(uint32_t value)
{
    return value <= 5000;
}
bool ReadLimits(CtrlStepMotor* const* motors, uint32_t first, uint32_t last, int parameter)
{
    // 先一次性发出全部查询，再统一等待，避免每个节点和参数串行阻塞。
    const uint32_t deadline = HAL_GetTick() + 900;
    for (uint32_t round = 0; round < 3; ++round) {
        bool pending = false;
        bool complete = true;
        for (uint32_t n = first; n <= last; ++n) {
            if (!motors[n] || !motors[n]->isOnline) continue;
            for (int p = 0; p < 3; ++p) {
                if (parameter >= 0 && parameter != p) continue;
                // 每次读取都重新查询节点，禁止复用上一次限制参数。
                pending = true;
                complete = false;
                if (!motors[n]->QueryLimit(p)) osDelay(2);
            }
        }
        if (complete) return true;
        if (!pending) return true;
        const uint32_t waitDeadline = HAL_GetTick() + 250;
        while (HAL_GetTick() < waitDeadline && HAL_GetTick() < deadline) {
            complete = true;
            for (uint32_t n = first; n <= last && complete; ++n) {
                if (!motors[n] || !motors[n]->isOnline) continue;
                for (int p = 0; p < 3; ++p) {
                    if (parameter >= 0 && parameter != p) continue;
                    if (!(motors[n]->limitReceivedMask & (1u << p))) {
                        complete = false;
                        break;
                    }
                }
            }
            if (complete) return true;
            osDelay(5);
        }
    }
    return false;
}

bool ReadLimit(CtrlStepMotor* motor, int parameter)
{
    if (!motor || parameter < 0 || parameter > 2) return false;
    CtrlStepMotor* motors[2] = {nullptr, motor};
    return ReadLimits(motors, 1, 1, parameter);
}

bool ReadJointAnglesFresh()
{
    uint32_t sequences[6] = {};
    for (int n = 1; n <= 6; ++n) {
        sequences[n - 1] = dummy.motorJ[n]->angleSequence;
        dummy.motorJ[n]->UpdateAngle();
    }
    const uint32_t started = HAL_GetTick();
    while (HAL_GetTick() - started < 120) {
        bool complete = true;
        for (int n = 1; n <= 6; ++n) {
            if (dummy.motorJ[n]->angleSequence == sequences[n - 1]) {
                complete = false;
                break;
            }
        }
        if (complete) return true;
        osDelay(2);
    }
    return false;
}

void ReadTeachPoint(StreamSink& output)
{
    static uint32_t sequence = 0;
    const auto epoch = dummy.stopEpoch;
    const auto mode = dummy.TeachModeName();
    if (dummy.robotState != DummyRobot::STATE_TEACHING || dummy.scheduledActions) {
        Respond(output, "TeachPoint Error: state=%s", dummy.StateName());
        return;
    }
    if (!ReadJointAnglesFresh()) {
        Respond(output, "TeachPoint Error: stale_joints");
        return;
    }
    char values[7][24] = {};
    for (int i = 0; i < 6; ++i) {
        auto* motor = dummy.motorJ[i + 1];
        const float joint = motor->angle + dummy.initPose.a[i];
        if (HAL_GetTick() - motor->lastAngleTick > 250 || !std::isfinite(joint) ||
            joint < motor->angleLimitMin || joint > motor->angleLimitMax) {
            Respond(output, "TeachPoint Error: invalid_joint");
            return;
        }
        FormatFixed(values[i], sizeof(values[i]), joint, 3);
    }
    char feedback[16];
    float percent = 0;
    if (const char* reason = dummy.ReadHandFeedback(feedback, &percent)) {
        Respond(output, "TeachPoint Error: hand_feedback_invalid HAND_REASON:%s", reason);
        return;
    }
    FormatFixed(values[6], sizeof(values[6]), percent, 2);
    if (dummy.robotState != DummyRobot::STATE_TEACHING || dummy.stopEpoch != epoch ||
        dummy.scheduledActions || strcmp(mode, dummy.TeachModeName())) {
        Respond(output, "TeachPoint Error: state_changed");
        return;
    }
    char speed[16];
    FormatFixed(speed, sizeof(speed), dummy.GetJointSpeed(), 4);
    char action[8] = {};
    dummy.RecordedAction(action, sizeof(action), percent, feedback[2] - '0');
    Respond(output, "TeachPoint OK %s %s %s %s %s %s HAND:%s HAND_VALID:1 SEQ:%lu MS:%lu TEACH_MODE:%s ACTION:%s %s SPEED:%s",
            values[0], values[1], values[2], values[3], values[4], values[5],
            values[6], ++sequence, HAL_GetTick(), mode, action, feedback, speed);
}

void Execute(const Message& message)
{
    TransactionSink output(Output(message.channel), message.request);
    const char* tag = Tag(message.text);
    bool query = Query(message.text);
    if (!query && dummy.robotState != DummyRobot::STATE_NORMAL) {
        Respond(output, "%s Error: state=%s", tag, dummy.StateName());
        return;
    }
    char text[128];
    memcpy(text, message.text, sizeof(text));
    char* arguments[8];
    int count = Tokens(text, arguments, 8);
    if (count < 1) { Respond(output, "%s Error: bad_args", tag); return; }
    const char* command = arguments[0];
    uint32_t node = 0;
    if (count >= 2) Unsigned(arguments[1], node);
    if (query) {
        if (!strcmp(command, "#TEACH_POINT")) {
            if (count != 1) { Respond(output, "TeachPoint Error: bad_args"); return; }
            ReadTeachPoint(output);
        } else if (!strcmp(command, "#GETCMDMODE")) {
            if (count != 1) { Respond(output, "GetCmdMode Error: bad_args"); return; }
            char ratio[24];
            FormatFixed(ratio, sizeof(ratio), dummy.SpeedRatio(), 2);
            Respond(output, "GetCmdMode OK MODE:%u NAME:%s RATIO:%s STATE:%s", dummy.commandMode,
                dummy.ModeName(), ratio, dummy.StateName());
        } else if (!strcmp(command, "#GETLIMIT")) {
            bool all = count == 1 || (count == 2 && (!strcmp(arguments[1], "all") || !strcmp(arguments[1], "ALL")));
            int parameter = count == 3 ? LimitParameter(arguments[2]) : -1;
            if (count > 3 || (!all && (node < 1 || node > 7)) || (count == 3 && parameter < 0)) {
                Respond(output, "GetLimit Error: bad_args"); return;
            }
            Respond(output, "GetLimit Begin STATE:%s", dummy.StateName());
            const uint32_t first = all ? 1 : node;
            const uint32_t last = all ? 7 : node;
            bool complete = ReadLimits(dummy.motorJ, first, last, parameter);
            for (uint32_t n = first; n <= last; ++n) {
                auto* motor = dummy.motorJ[n];
                char line[192] = {};
                size_t used = static_cast<size_t>(snprintf(line, sizeof(line), "LIMIT NODE:%lu", n));
                if (!motor || !motor->isOnline) {
                    complete = false;
                    Respond(output, "LIMIT NODE:%lu NL", n);
                    continue;
                }
                for (int p = 0; p < 3; ++p) if (parameter < 0 || parameter == p) {
                    char configured[24] = {};
                    char applied[24] = {};
                    const bool received = motor && (motor->limitReceivedMask & (1u << p));
                    if (received) {
                        FormatFixed(configured, sizeof(configured), motor->limits[p], 2);
                        FormatFixed(applied, sizeof(applied), motor->appliedLimits[p], 2);
                    } else {
                        complete = false;
                        strcpy(configured, "NL");
                        strcpy(applied, "NL");
                    }
                    used += static_cast<size_t>(snprintf(line + used, sizeof(line) - used,
                        " %s:%s/%s", limitNames[p], configured, applied));
                }
                Respond(output, "%s", line);
            }
            if (complete) Respond(output, "GetLimit End");
            else Respond(output, "GetLimit Error: read_failed state=%s", dummy.StateName());
        } else if (!strcmp(command, "#STATUS")) {
            // 状态查询必须先主动探测全部节点，避免把上次探测结果当作实时在线状态。
            bool armOnline = true;
            for (uint8_t n = 1; n <= 6; ++n)
                if (!dummy.CheckNodeOnline(n)) armOnline = false;
            dummy.CheckNodeOnline(7);
            const auto fault = dummy.motionFault;
            const auto statusMask = __get_PRIMASK();
            __disable_irq();
            const bool active = dummy.TaskActive();
            const uint32_t pending = dummy.scheduledActions;
            __set_PRIMASK(statusMask);
            char feedback[16];
            float measured;
            const char* reason = dummy.ReadHandFeedback(feedback, nullptr, &measured);
            bool abnormal = !armOnline || dummy.robotState == DummyRobot::STATE_EMERGENCY_STOP ||
                strcmp(fault.reason, "none") != 0 || dummy.canDroppedFrames != 0;
            for (int n = 1; n <= 6; ++n)
                abnormal = abnormal || !dummy.motorJ[n]->isOnline || dummy.motorJ[n]->isStalled;
#if defined(STM32F4)
            const uint32_t currentEsr = CAN1->ESR;
            abnormal = abnormal || can1Ctx.errorCaptured || can1Ctx.tx_semaphore_timeout_cnt ||
                can1Ctx.tx_add_fail_cnt || can1Ctx.tx_policy_reject_cnt || can1Ctx.tx_abort_cnt ||
                can1Ctx.tx_error_cnt || (currentEsr & (CAN_ESR_TEC | CAN_ESR_REC | CAN_ESR_EWGF |
                CAN_ESR_EPVF | CAN_ESR_BOFF)) != 0;
#endif
            Respond(output, "Status OK STATE:%s ENABLED:%u HOMED:%u ACTIVE:%u QUEUE:%lu HAND_CAL:%u HAND_REF:%u HAND_REASON:%s CLOSED:%.2f OPENED:%.2f",
                    dummy.StateName(), dummy.IsEnabled(), dummy.IsHomed(), active,
                    active && pending ? pending - 1 : pending,
                    dummy.IsHandCalibrationValid(), unsigned(dummy.HasHandReference()),
                    reason ? reason : "none", dummy.hand2->ClosedAngle, dummy.hand2->OpenedAngle);
            Respond(output, "FW:%s TEACH_MODE:%s RGB_ENABLED:%u RGB_MODE:%lu GROUP8:1 HAND_PAIR:2",
                    CONFIG_FW_VERSION_TEXT, dummy.TeachModeName(),
                    static_cast<unsigned>(dummy.GetRGBEnabled()), dummy.GetRGBMode());
            char faultError[24];
            FormatFixed(faultError, sizeof(faultError), fault.error, 2);
            Respond(output, "FAULT:%s NODE:%lu AGE_MS:%lu ERROR_DEG:%s FINISHED:%lu STALLED:%lu",
                    fault.reason, fault.node, fault.feedbackAge, faultError, fault.finished, fault.stalled);
            if (abnormal) {
            Respond(output, "HAND_TX ATTEMPTS:%lu STATE:%lu EPOCH:%lu RESULT:%ld",
                    dummy.handHoldAttempts, dummy.handHoldLastState,
                    dummy.handHoldLastEpoch, dummy.handHoldLastResult);
#if defined(STM32F4)
            Respond(output, "CAN_TX TRY:%lu SENT:%lu TIMEOUT:%lu ADD_FAIL:%lu POLICY:%lu COMPLETE:%lu ABORT:%lu ERROR:%lu INVALID:%lu RECOVER:%lu FAIL_STAGE:%lu FAIL_NODE:%u FAIL_CMD:%u LAST_ERR:%lu LAST_NODE:%u LAST_CMD:%u",
                    can1Ctx.tx_attempt_cnt, can1Ctx.tx_msg_cnt, can1Ctx.tx_semaphore_timeout_cnt,
                    can1Ctx.tx_add_fail_cnt, can1Ctx.tx_policy_reject_cnt, can1Ctx.tx_complete_cnt,
                    can1Ctx.tx_abort_cnt, can1Ctx.tx_error_cnt, can1Ctx.tx_invalid_context_cnt,
                    can1Ctx.tx_token_recover_cnt, can1Ctx.tx_last_fail_stage,
                    can1Ctx.tx_last_fail_node_id, can1Ctx.tx_last_fail_command,
                    can1Ctx.tx_last_error_code,
                    can1Ctx.tx_last_node_id, can1Ctx.tx_last_command);
#endif
#if defined(STM32F4)
            // LAST_ERR 是历史值。一次读取当前总线状态，回调计数用于跨查询比较。
            const auto irqMask = __get_PRIMASK();
            __disable_irq();
            const uint32_t esr = CAN1->ESR;
            const bool captured = can1Ctx.errorCaptured;
            const uint32_t callbacks = can1Ctx.ErrorCallbackCnt;
            const uint32_t tick = can1Ctx.errorTick, errorEsr = can1Ctx.errorEsr, tsr = can1Ctx.errorTsr;
            const uint32_t tir[] = {can1Ctx.errorMailbox[0], can1Ctx.errorMailbox[1], can1Ctx.errorMailbox[2]};
            __set_PRIMASK(irqMask);
            Respond(output, "CAN_BUS CALLBACKS:%lu TEC:%lu REC:%lu WARN:%u PASSIVE:%u OFFLINE:%u",
                    callbacks, (esr & CAN_ESR_TEC) >> CAN_ESR_TEC_Pos,
                    (esr & CAN_ESR_REC) >> CAN_ESR_REC_Pos, unsigned(!!(esr & CAN_ESR_EWGF)),
                    unsigned(!!(esr & CAN_ESR_EPVF)), unsigned(!!(esr & CAN_ESR_BOFF)));
            Respond(output, "CAN_ANGLE MERGED:%lu EXPIRED:%lu", can1Ctx.angles.merged, can1Ctx.angles.expired);
            if (captured)
                Respond(output, "CAN_EVENT MS:%lu ESR:%08lX TSR:%08lX TIR:%08lX,%08lX,%08lX",
                        tick, errorEsr, tsr, tir[0], tir[1], tir[2]);
#endif
            }
            for (int n = 1; n <= 7; ++n) {
                auto* motor = dummy.motorJ[n];
                const uint32_t received = motor->lastResponseTick;
                const uint32_t age = HAL_GetTick() - received;
                char angle[24];
                const bool expectedHandStall = n == 7 && dummy.IsExpectedHandStall();
                if (n == 7 && !std::isfinite(measured)) strcpy(angle, "NA");
                else FormatFixed(angle, sizeof(angle), n == 7 ? measured : motor->angle, 2);
                Respond(output, "%s[%d] %s age=%lums angle=%s finished=%u stalled=%u%s", n == 7 ? "HD" : "J", n,
                    motor->isOnline ? "OL" : "NL", motor->isOnline ? static_cast<unsigned long>(age) : 0xfffffffful,
                    angle, motor->state == CtrlStepMotor::FINISH,
                    expectedHandStall ? 0u : unsigned(motor->isStalled),
                    expectedHandStall ? " expected_stall=1" : "");
            }
            Respond(output, "Status End");
        } else if (!strcmp(command, "#GETJPOS") || !strcmp(command, "#GETLPOS")) {
            if (!ReadJointAnglesFresh()) {
                Respond(output, "%s Error: stale_joints", Tag(command));
                return;
            }
            dummy.UpdateJointAnglesCallback();
            char field[16], feedback[80];
            float measured;
            const char* reason = dummy.ReadHandFeedback(field, nullptr, &measured);
            if (reason && std::isfinite(measured)) {
                char raw[24];
                FormatFixed(raw, sizeof(raw), measured, 2);
                snprintf(feedback, sizeof(feedback), "%s HAND_REASON:%s J7_RAW:%s", field, reason, raw);
            } else if (reason) snprintf(feedback, sizeof(feedback), "%s HAND_REASON:%s", field, reason);
            else strcpy(feedback, field);
            if (!strcmp(command, "#GETJPOS")) {
                auto& j = dummy.currentJoints;
                char value[6][24];
                for (int i = 0; i < 6; ++i) FormatFixed(value[i], sizeof(value[i]), j.a[i], 2);
                Respond(output, "GetJPos OK %s %s %s %s %s %s %s", value[0], value[1], value[2],
                        value[3], value[4], value[5], feedback);
            } else {
                dummy.UpdateJointPose6D();
                auto& p = dummy.currentPose6D;
                char value[6][24];
                const float pose[6] = {p.X, p.Y, p.Z, p.A, p.B, p.C};
                for (int i = 0; i < 6; ++i) FormatFixed(value[i], sizeof(value[i]), pose[i], 2);
                Respond(output, "GetLPos OK %s %s %s %s %s %s %s", value[0], value[1], value[2],
                        value[3], value[4], value[5], feedback);
            }
        } else if (!strcmp(command, "#GETSPEED")) {
            char speed[24];
            FormatFixed(speed, sizeof(speed), dummy.GetJointSpeed(), 2);
            Respond(output, "GetSpeed OK SPEED:%s", speed);
        } else if (!strcmp(command, "#ONLINE")) {
            if (count == 1) {
                bool online = dummy.CheckAllNodesOnline();
                Respond(output, "Online OK %s", online ? "all_online" : "has_offline");
                for (int n = 1; n <= 7; ++n) Respond(output, "%s[%d] %s", n == 7 ? "HAND" : "J", n, dummy.motorJ[n]->isOnline ? "OL" : "NL");
            } else if (count == 2 && node >= 1 && node <= 7) {
                bool online = dummy.CheckNodeOnline(node);
                Respond(output, "Online OK node=%lu %s", node, online ? "OL" : "NL");
            } else Respond(output, "Online Error: bad_args");
            Respond(output, "Online End");
        } else {
            bool all = count == 1 || (count == 2 && (!strcmp(arguments[1], "all") || !strcmp(arguments[1], "ALL")));
            int parameter = count == 3 ? Parameter(arguments[2]) : -1;
            if ((!all && (node < 1 || node > 7)) || count > 3 || (count == 3 && parameter < 0)) {
                Respond(output, "%s Error: bad_args", tag);
                return;
            }
            for (uint32_t n = all ? 1 : node; n <= (all ? 7 : node); ++n) {
                auto* motor = dummy.motorJ[n];
                uint8_t received = ReadParameters(motor, parameter);
                uint8_t expected = parameter < 0 ? 15 : parameterMasks[parameter];
                char line[160] = {};
                size_t used = static_cast<size_t>(snprintf(line, sizeof(line), "J%lu %s", n,
                    received == expected ? "OL" : "NL"));
                if (received == expected) {
                    for (int p = 0; p < 4; ++p) {
                        if (parameter < 0 || parameter == p) {
                            used += static_cast<size_t>(snprintf(line + used, sizeof(line) - used,
                                " %s:%ld", parameterNames[p], static_cast<long>(Value(motor, p))));
                        }
                    }
                }
                Respond(output, "%s", line);
            }
            Respond(output, "%s OK STATE:%s", tag, dummy.StateName());
        }
        return;
    }

    struct MaintenanceGuard {
        bool owned = false;
        ~MaintenanceGuard() { if (owned) dummy.maintenanceActive = false; }
    } guard;
    uint32_t interruptMask = __get_PRIMASK();
    __disable_irq();
    if (!dummy.maintenanceActive && !dummy.scheduledActions && !dummy.TaskActive() &&
        dummy.robotState == DummyRobot::STATE_NORMAL) {
        dummy.maintenanceActive = true;
        guard.owned = true;
    }
    __set_PRIMASK(interruptMask);
    if (!guard.owned) {
        Respond(output, "%s Error: busy", tag); return;
    }
    // 灯效、手爪标定作废会立即擦写 REF Flash（约 1～2 秒，期间 CAN 暂停，子板看门狗会锁存停机），
    // 只允许在整机和手爪都失能、没有任务时执行。
    const bool offsetAll = count == 2 && (!strcmp(arguments[1], "all") || !strcmp(arguments[1], "ALL"));
    const bool writesRefFlash = !strcmp(command, "!RGB_MODE") || !strcmp(command, "!RGB_CUSTOM") ||
        (!strcmp(command, "#OFFSET_J") && count == 2 && (offsetAll || node == 7));
    if (writesRefFlash && (dummy.IsEnabled() || dummy.hand2->isEnabled() || dummy.TaskActive())) {
        Respond(output, "%s Error: disable_first", tag); return;
    }
    // RGB 不进入运动队列，也不触发 HOME。
    if ((!strcmp(command, "!RGB_ON") || !strcmp(command, "!RGB_OFF")) && count == 1) {
        const auto result = dummy.SetRGBEnable(!strcmp(command, "!RGB_ON"));
        if (result == RgbMemory::Result::Saved) Respond(output, "%s OK", tag);
        else if (result == RgbMemory::Result::DisableFirst) Respond(output, "%s Error: disable_first", tag);
        else Respond(output, "%s Error: save_failed", tag);
        return;
    }
    if (!strcmp(command, "!RGB_MODE") && count == 2 && Unsigned(arguments[1], node) && node <= 11) {
        dummy.SetRGBMode(node); Respond(output, "RGB_MODE OK mode=%lu", node); return;
    }
    if (!strcmp(command, "!RGB_CUSTOM") && count == 4) {
        uint32_t colors[3];
        bool valid = true;
        for (int i = 0; i < 3; ++i) if (!Unsigned(arguments[i + 1], colors[i]) || colors[i] > 255) valid = false;
        if (valid) {
            rgb.customR = colors[0]; rgb.customG = colors[1]; rgb.customB = colors[2];
            dummy.SetRGBMode(8); Respond(output, "RGB_CUSTOM OK"); return;
        }
    }
    if (!strcmp(command, "!HD_I") && count == 2) {
        float current;
        if (Number(arguments[1], current) && current > 0 && current <= 1.2f) {
            if (!ReadLimit(dummy.hand2, 2)) { Respond(output, "HD_I Error: read_failed"); return; }
            if (dummy.robotState != DummyRobot::STATE_NORMAL) { Respond(output, "HD_I Error: state=%s", dummy.StateName()); return; }
            dummy.hand2->current = fminf(current, dummy.hand2->limits[2]);
            char currentText[24];
            FormatFixed(currentText, sizeof(currentText), dummy.hand2->current, 3);
            Respond(output, "HD_I OK current=%s", currentText); return;
        }
    }
    const bool setLimit = !strcmp(command, "#SETLIMIT");
    int legacyLimit = !strcmp(command, "#ACC_J") ? 0 : !strcmp(command, "#SPEED_J") ? 1 : !strcmp(command, "#I_LIMIT_J") ? 2 : -1;
    if (setLimit || legacyLimit >= 0) {
        int first = -1; float values[3] = {}; bool valid = node >= 1 && node <= 7;
        if (setLimit && count == 5) {
            for (int p = 0; p < 3; ++p)
                valid = Number(arguments[p + 2], values[p]) && ValidLimit(node, p, values[p]) && valid;
        } else if ((setLimit && count == 4) || (legacyLimit >= 0 && count == 3)) {
            first = setLimit ? LimitParameter(arguments[2]) : legacyLimit;
            valid = first >= 0 && valid;
            if (first >= 0) valid = Number(arguments[count - 1], values[first]) && ValidLimit(node, first, values[first]) && valid;
        } else valid = false;
        if (!valid) { Respond(output, "%s Error: bad_args", tag); return; }
        if (node == 7 && !dummy.motorJ[7]->isOnline) {
            Respond(output, "%s Error: hand_offline", tag);
            return;
        }
        auto* motor = dummy.motorJ[node];
        for (int p = 0; p < 3; ++p) if (first < 0 || first == p) {
            if (dummy.robotState != DummyRobot::STATE_NORMAL) { Respond(output, "%s Error: state=%s", tag, dummy.StateName()); return; }
            if (!motor->SetLimit(p, values[p])) { Respond(output, "%s Error: send_failed", tag); return; }
            if (!Saved(motor)) { Respond(output, "%s Error: save_failed state=%s", tag, dummy.StateName()); return; }
            if (!ReadLimit(motor, p) || fabsf(motor->limits[p] - values[p]) > (p == 2 ? 0.0011f : 0.00003f)) {
                Respond(output, "%s Error: verify_failed", tag); return;
            }
        }
        if (dummy.robotState != DummyRobot::STATE_NORMAL) { Respond(output, "%s Error: state=%s", tag, dummy.StateName()); return; }
        dummy.ApplyModeAcceleration();
        Respond(output, "%s OK node=%lu saved=1 verified=1", tag, node); return;
    }
    bool setPid = !strcmp(command, "#SETPID") || !strcmp(command, "SETPID");
    bool legacyPid = strncmp(command, "#SET_DCE_", 9) == 0;
    if (setPid || legacyPid) {
        int first = -1;
        uint32_t values[4] = {};
        bool valid = node >= 1 && node <= 7;
        if (setPid && count == 6) {
            for (int p = 0; p < 4; ++p)
                if (!Unsigned(arguments[p + 2], values[p]) || !ValidPidValue(values[p])) valid = false;
        } else if (setPid && count == 4) {
            first = Parameter(arguments[2]);
            valid = valid && first >= 0;
            if (first >= 0 && (!Unsigned(arguments[3], values[first]) || !ValidPidValue(values[first]))) valid = false;
        } else if (legacyPid && count == 3) {
            first = Parameter(command + 9);
            valid = valid && first >= 0;
            if (first >= 0 && (!Unsigned(arguments[2], values[first]) || !ValidPidValue(values[first]))) valid = false;
        } else valid = false;
        if (!valid) { Respond(output, "%s Error: bad_args", tag); return; }
        if (node == 7 && !dummy.motorJ[7]->isOnline) {
            Respond(output, "%s Error: hand_offline", tag);
            return;
        }
        auto* motor = dummy.motorJ[node];
        for (int p = 0; p < 4; ++p) if (first < 0 || p == first) {
            if (dummy.robotState != DummyRobot::STATE_NORMAL) break;
            SetParameter(motor, p, values[p]);
            if (!Saved(motor)) { Respond(output, "%s Error: save_failed state=%s", tag, dummy.StateName()); return; }
        }
        bool saved = Saved(motor);
        uint8_t received = ReadParameters(motor, first);
        for (int p = 0; p < 4; ++p) if (first < 0 || first == p) {
            if (!(received & parameterMasks[p]) || Value(motor, p) != static_cast<int32_t>(values[p])) saved = false;
        }
        if (saved && dummy.robotState == DummyRobot::STATE_NORMAL) Respond(output, "%s OK node=%lu", tag, node);
        else Respond(output, "%s Error: verify_failed state=%s", tag, dummy.StateName());
        return;
    }
    if (!strcmp(command, "#OFFSET_J") && count == 2) {
        bool all = !strcmp(arguments[1], "all") || !strcmp(arguments[1], "ALL");
        if (!all && (node < 1 || node > 7)) { Respond(output, "OffsetJ Error: bad_args"); return; }
        if (!all && node == 7 && !dummy.motorJ[7]->isOnline) {
            Respond(output, "OffsetJ Error: hand_offline");
            return;
        }
        dummy.InvalidateHome();
        const bool handOnline = dummy.motorJ[7]->isOnline;
        const bool handCalibrate = all || node == 7;

        // 单节点 J1-J6：直接发 CAN 写零点，不需要整机使能。
        // 子板 0x15 命令是配置类，失能状态照常处理。
        if (!all && node >= 1 && node <= 6) {
            if (!dummy.motorJ[node]->isOnline) {
                Respond(output, "OffsetJ Error: offline node=%lu state=%s", node, dummy.StateName());
                return;
            }
            if (dummy.robotState != DummyRobot::STATE_NORMAL) {
                Respond(output, "OffsetJ Error: state=%s", dummy.StateName()); return;
            }
            if (!dummy.motorJ[node]->ApplyPositionAsHome()) {
                Respond(output, "OffsetJ Error: send_failed node=%lu state=%s", node, dummy.StateName());
                return;
            }
            if (!Saved(dummy.motorJ[node])) {
                Respond(output, "OffsetJ Error: save_failed node=%lu state=%s", node, dummy.StateName());
                return;
            }
            Respond(output, "OffsetJ OK saved");
            return;
        }

        // all 或单独 J7：手爪标定要写 REF Flash，必须整机和手爪都失能才能执行。
        // （writesRefFlash 保护在上方已拦截，这里不再重复检查）
        const auto fail = [&](const char* reason, uint32_t failedNode = 0) {
            if (failedNode) Respond(output, "OffsetJ Error: %s node=%lu state=%s", reason, failedNode, dummy.StateName());
            else Respond(output, "OffsetJ Error: %s state=%s", reason, dummy.StateName());
        };
        // all 模式：先整机临时使能，逐节点写 J1-J6 零点，再失能，最后跑手爪标定。
        bool autoEnabled = false;
        if (all && !dummy.IsEnabled()) {
            if (!dummy.SetEnable(true)) {
                Respond(output, "OffsetJ Error: enable_failed state=%s", dummy.StateName());
                return;
            }
            autoEnabled = true;
        }
        for (uint32_t n = all ? 1 : node; n <= (all ? 7 : node); ++n) {
            if (dummy.robotState != DummyRobot::STATE_NORMAL) { Respond(output, "OffsetJ Error: state=%s", dummy.StateName()); return; }
            // all 模式下 J7 由完整手爪标定处理，不直接写单节点零点。
            if (n == 7 && handCalibrate) continue;
            if (!dummy.motorJ[n]->isOnline) { fail("offline", n); return; }
            if (!dummy.motorJ[n]->ApplyPositionAsHome()) { fail("send_failed", n); return; }
            if (!Saved(dummy.motorJ[n])) { fail("save_failed", n); return; }
        }
        if (autoEnabled && !dummy.DisableForMaintenance()) {
            Respond(output, "OffsetJ Error: disable_failed state=%s", dummy.StateName());
            return;
        }
        // 六轴零点写完并已失能；手爪离线时六轴结果保留，但明确返回离线。
        if (all && !handOnline) {
            Respond(output, "OffsetJ Error: hand_offline ARM:1 state=%s", dummy.StateName());
            return;
        }
        // 六轴零点写完并已失能，手爪在线时接着执行完整手爪标定。
        if (handCalibrate) {
            if (!dummy.CalibrateHand()) {
                Respond(output, "OffsetJ Error: hand_calibration_failed node=7 state=%s", dummy.StateName());
                return;
            }
            Respond(output, "OffsetJ OK %s HAND:calibrated", all ? "all saved" : "saved");
            return;
        }
        Respond(output, "OffsetJ OK %s", all ? "all saved" : "saved");
        return;
    }
    if (!strcmp(command, "#CMDMODE") && count == 2 && node >= 1 && node <= 4) {
        dummy.SetCommandMode(node); Respond(output, "CmdMode OK mode=%lu", node); return;
    }
    if (!strcmp(command, "#REBOOT") && (count == 1 || (count == 2 && Unsigned(arguments[1], node) && node <= 7))) {
        const bool rebootAllNodes = count == 1;
        const bool rebootRefOnly = count == 2 && node == 0;

        // 检查所有轴是否在线
        for (uint32_t n = 1; n <= 6; ++n) {
            if (!dummy.motorJ[n]->isOnline) {
                Respond(output, "Reboot Error: offline node=%lu", n);
                return;
            }
        }

        // 获取最新角度状态
        for (uint32_t n = 1; n <= 6; ++n) {
            const uint32_t before = dummy.motorJ[n]->angleSequence;
            if (!dummy.motorJ[n]->RequestAngle()) {
                Respond(output, "Reboot Error: status_send_failed node=%lu", n);
                return;
            }
            const uint32_t start = HAL_GetTick();
            while (dummy.motorJ[n]->angleSequence == before && HAL_GetTick() - start < 45)
                osDelay(1);
            if (dummy.motorJ[n]->angleSequence == before) {
                Respond(output, "Reboot Error: status_timeout node=%lu", n);
                return;
            }
        }
        dummy.UpdateJointAnglesCallback();

        // 重启条件：未使能状态下可直接重启（宽松模式）
        // 因为未使能时机械臂处于自由状态，可手动调整到任意位置
        if (dummy.IsEnabled()) {
            Respond(output, "Reboot Error: must_be_disabled");
            return;
        }
        if (rebootRefOnly) {
            Respond(output, "Reboot OK");
            osDelay(150);
            if (dummy.robotState == DummyRobot::STATE_NORMAL) dummy.RebootRef();
            return;
        }
        const uint32_t firstNode = rebootAllNodes ? 1 : node;
        const uint32_t lastNode = rebootAllNodes ? 7 : node;
        for (uint32_t n = firstNode; n <= lastNode; ++n) {
            if (!dummy.motorJ[n]->isOnline) {
                Respond(output, "Reboot Error: offline node=%lu", n);
                return;
            }
        }
        Respond(output, "Reboot OK");
        osDelay(150);
        if (dummy.robotState != DummyRobot::STATE_NORMAL) return;
        const bool sent = rebootAllNodes ? dummy.motorJ[ALL]->Reboot() : dummy.motorJ[node]->Reboot();
        if (!sent) return;
        if (rebootAllNodes) { osDelay(200); if (dummy.robotState == DummyRobot::STATE_NORMAL) HAL_NVIC_SystemReset(); }
        return;
    }
    if (count == 3 && node >= 1 && node <= 7) {
        float value;
        if (Number(arguments[2], value)) {
            bool valid = false;
            if (!strcmp(command, "#ACC_J") && value > 0) {
                dummy.motorJ[node]->SetAcceleration(value);
                valid = true;
            } else if (!strcmp(command, "#SPEED_J") && value >= 0) {
                dummy.motorJ[node]->SetVelocityLimit(value);
                valid = true;
            } else if (!strcmp(command, "#I_LIMIT_J") && value >= 0) {
                dummy.motorJ[node]->SetCurrentLimit(value);
                valid = true;
            }
            if (valid) { Respond(output, "%s OK node=%lu", tag, node); return; }
        }
    }
    Respond(output, "%s Error: bad_args", tag);
}
void MaintenanceThread(void*)
{
    for (;;) ProcessAsciiCommand(osWaitForever);
}
void Receive(const char* input, size_t length, StreamSink& baseOutput)
{
    if (!length) return;
    Message message{};
    if (length > 2 && input[0] == 'T' && input[1] == ':') {
        const char* space = static_cast<const char*>(memchr(input, ' ', length));
        if (!space || space - input > 12) { Respond(baseOutput, "Command Error: bad_args"); return; }
        char number[12] = {};
        memcpy(number, input + 2, space - input - 2);
        if (!Unsigned(number, message.request) || !message.request) { Respond(baseOutput, "Command Error: bad_args"); return; }
        size_t prefix = space + 1 - input;
        input += prefix;
        length -= prefix;
    }
    TransactionSink output(baseOutput, message.request);
    if (!length || length >= sizeof(Message::text)) { Respond(output, "Command Error: too_long"); return; }
    memcpy(message.text, input, length);
    // 仅规范命令名的大小写，参数保留原文；禁止把多行当作一条指令。
    for (size_t i = 0; i < length; ++i) {
        if (message.text[i] == '\r' || message.text[i] == '\n' || message.text[i] == 0) { Respond(output, "Command Error: bad_args"); return; }
    }
    size_t end = length;
    while (end && (message.text[end - 1] == ' ' || message.text[end - 1] == '\t')) message.text[--end] = 0;
    for (size_t i = 0; i < end && message.text[i] != ' ' && message.text[i] != '\t'; ++i)
        message.text[i] = toupper(static_cast<unsigned char>(message.text[i]));
    const char* command = message.text;
    if (!strcmp(command, "!STOP")) {
        dummy.commandHandler.EmergencyStop();
        Respond(output, "Stop OK STATE:%s", dummy.StateName()); return;
    }
    if (!strcmp(command, "!PAUSE")) {
        bool accepted = dummy.commandHandler.Pause();
        if (accepted) Respond(output, "Pause OK STATE:%s", dummy.StateName());
        else Respond(output, "Pause Error: state=%s", dummy.StateName());
        return;
    }
    if (!strcmp(command, "!RESUME")) {
        const char* previous = dummy.StateName();
        dummy.commandHandler.Resume();
        Respond(output, "Resume OK FROM:%s STATE:%s", previous, dummy.StateName()); return;
    }
    const char* tag = Tag(command);
    if (!Query(command) && dummy.robotState != DummyRobot::STATE_NORMAL &&
        !dummy.AllowsTeachCommand(command)) {
        Respond(output, "%s Error: state=%s", tag, dummy.StateName()); return;
    }
    message.channel = output.channelType;
    if (Action(command)) {
        if (!ValidAction(command)) { Respond(output, "%s Error: bad_args", tag); return; }
        // 手爪标定结束时写 REF Flash，必须在整机失能时执行（标定期间只使能手爪）。
        if (!strcmp(command, "!HD_ZERO") && dummy.IsEnabled()) {
            Respond(output, "%s Error: disable_first", tag); return;
        }
        uint32_t space = dummy.commandHandler.Push(command, output.channelType, message.request);
        if (space == 0xfd) Respond(output, "%s Error: not_enabled", tag);
        else if (space == 0xfc) Respond(output, "%s Error: busy", tag);
        else if (space == 0xfa) Respond(output, "%s Replaced MODE:2", tag);
        else if (space == 0xfe) Respond(output, "%s Error: state=%s", tag, dummy.StateName());
        else if (space >= 0xfb) Respond(output, "%s Error: queue_full", tag);
        else Respond(output, "%s Accepted Q:%lu", tag, 16 - space);
        return;
    }
    if (!maintenanceQueue || osMessageQueuePut(maintenanceQueue, &message, 0, 0) != osOK)
        Respond(output, "%s Error: queue_full", tag);
}
}

bool ProcessAsciiCommand(uint32_t timeout)
{
    Message message;
    if (osMessageQueueGet(maintenanceQueue, &message, nullptr, timeout) != osOK) return false;
    Execute(message);
    return true;
}

void InitAsciiCommands()
{
    maintenanceQueue = osMessageQueueNew(16, sizeof(Message), nullptr);
    if (!maintenanceQueue)
    {
        HandleRuntimeInitFailure();
    }
    const osThreadAttr_t attributes = {
        .name = "QueryConfigTask",
        .stack_size = 3072,
        .priority = osPriorityNormal,
    };
    osThreadId_t maintenanceTaskHandle = osThreadNew(MaintenanceThread, nullptr, &attributes);
    if (!maintenanceTaskHandle)
    {
        HandleRuntimeInitFailure();
    }
}
void OnUsbAsciiCmd(const char* command, size_t length, StreamSink& output) { Receive(command, length, output); }
void OnUart4AsciiCmd(const char* command, size_t length, StreamSink& output) { Receive(command, length, output); }
void OnUart5AsciiCmd(const char* command, size_t length, StreamSink& output) { Receive(command, length, output); }
