// 本文件由 run.py 接在生产类和方法之后，禁止接入物理 CAN 或串口。
using HandRelease::Hold;
static StepHand hand(&hcan1, 7);
DummyRobot dummy(&hcan1);
static CAN_context bus;
static unsigned writes, queries, cases;

DummyRobot::DummyRobot(CAN_HandleTypeDef* handle) : hcan(handle) {
    hand2 = &hand;
    for (auto& motor : motorJ) motor = hand2;
    handReferenced = handCalibrationValid = isEnabled = true;
    hand.ClosedAngle = 0;
    hand.OpenedAngle = -193.90f;
}
DummyRobot::~DummyRobot() = default;
bool DummyRobot::IsEnabled() { return isEnabled; }
bool DummyRobot::EnsureHomed() { return true; }
void DummyRobot::SetRGBAutoSubState(uint8_t) {}
void DummyRobot::UpdateJointAnglesCallback() { assert(false); }
bool DummyRobot::TryMotionFault(const char* reason, uint8_t node, float error, uint32_t) {
    motionFault = {reason, node, 0, error};
    return true;
}
CAN_context* get_can_ctx(CAN_HandleTypeDef* handle) {
    bus.handle = handle;
    return &bus;
}

struct Feedback {
    float angle;
    uint8_t finished = 1, stalled = 0, raw = 1, flags = 0xa0;
    void emit() const {
        float turns = angle * hand.reduction / 360;
        uint8_t payload[] = {0, 0, 0, 0, finished, stalled, raw, flags};
        std::memcpy(payload, &turns, 4);
        CAN_RxHeaderTypeDef header{0x3a3, 0, CAN_ID_STD, CAN_RTR_DATA, 8, 0};
        OnCanMessage(&bus, &header, payload);
    }
};
static Feedback reply;
enum class Inject { None, Drop, QueryFail, Drift, Stop, Resume, Expire, NewFrame,
                    RunningThenFinished, WriteFail };
static Inject inject;

// 仅模拟发送和子板回读，使用生产授权、状态解析和失能逻辑。触发失能写入时再检查授权。
bool CanSendMessage(CAN_context*, uint8_t* data, CAN_TxHeaderTypeDef* frame, bool emergencyHold) {
    assert(frame->StdId >> 7 == 7 && frame->DLC == 8);
    const auto command = frame->StdId & 0x7f;
    if (command == 0x23) {
        assert(frame->RTR == CAN_RTR_REMOTE);
        ++queries;
        if (inject == Inject::QueryFail) return false;
        if (inject == Inject::Drift && queries == 2) reply.angle += 0.3f;
        if (inject == Inject::RunningThenFinished && queries == 1) {
            reply.finished = 0;
            reply.stalled = 0;
            reply.raw = 2;
        } else if (inject == Inject::RunningThenFinished && queries == 2) {
            reply.finished = 1;
            reply.stalled = 1;
            reply.raw = 4;
        }
        if (inject != Inject::Drop) reply.emit();
        if (inject == Inject::Stop && queries == 2) dummy.RequestEmergencyStopFromISR();
    } else {
        assert(frame->RTR == CAN_RTR_DATA);
        if (command == 0x01) {
            assert(data[0] == 0);
            if (inject == Inject::Resume) {
                dummy.RequestEmergencyStopFromISR();
                dummy.commandHandler.Resume();
            }
            if (inject == Inject::Expire) nowMs += 41;
            if (inject == Inject::NewFrame) reply.emit();
            if (inject == Inject::WriteFail) return false;
        } else {
            assert(command == 0x03 || command == 0x07);
        }
    }
    if (!dummy.CanTransmit(command, data, emergencyHold)) return false;
    if (command == 0x01) ++writes;
    return true;
}

static void begin() {
    dummy.commandHandler.Resume();
    hand.ClearClosingContact();
    hand.enabledFlag = true;
    inject = Inject::None;
    reply = {0};
    reply.emit();
}

static void hold(const char* command, Feedback feedback, Hold expected) {
    begin();
    reply = feedback;
    assert(dummy.RunHand(command) && hand.confirmedHold == expected);
}

static void release(Feedback sample, const char* reason = nullptr, Inject event = Inject::None) {
    writes = queries = 0;
    reply = sample;
    inject = event;
    const bool allowed = dummy.SetHandEnable(false);
    if (allowed != !reason || (reason && std::strcmp(reason, dummy.motionFault.reason))) {
        std::fprintf(stderr, "case=%u expected=%s got=%s\n", cases + 1,
                     reason ? reason : "ok", allowed ? "ok" : dummy.motionFault.reason);
        std::abort();
    }
    assert(!irqMask && hand.isEnabled() == !allowed);
    assert(writes == (allowed ? 1u : 0u));
    if (allowed) assert(queries >= 3 && hand.confirmedHold == Hold::None);
    else assert(dummy.motionFault.node == 7);
    ++cases;
}

int main() {
    bus.handle = &hcan1;
    // 现场日志的角度及完成、堵转位；原始状态 4 按 35 子板代码模拟，并非现场抓帧。
    const Feedback closed{-0.18f, 0, 1, 4}, opened{-193.28f, 0, 1, 4};
    hold("!HD_POS 0", {0}, Hold::PositionClosed);
    nowMs += 4500;
    release(closed);
    hold("!HD_POS 100", {-193.9f}, Hold::PositionOpen);
    release(opened);
    hold("!HD_POS 25", {-48.475f}, Hold::None);
    release({-48.475f});
    hold("!HD_C", {0, 1, 1}, Hold::CurrentClosed);
    release({-0.2f, 1, 1});
    hold("!HD_O", {-193.9f, 1, 1}, Hold::CurrentOpen);
    release({-193.8f, 1, 1});
    hold("!HD_C", {-30, 1, 1}, Hold::CurrentClosed);
    release({-30, 1, 1}, "hand_contact_off_endpoint");
    hold("!HD_C", {0, 1, 1}, Hold::CurrentClosed);
    release({0}, "hand_contact_lost");
    hold("!HD_O", {-193.9f, 1, 1}, Hold::CurrentOpen);
    release({-193.9f}, "hand_contact_lost");
    begin();
    release(closed, "hand_stalled");
    assert(dummy.motionFault.stalled && !dummy.motionFault.finished);
    release({0, 1, 1}, "hand_contact_unconfirmed");
    hold("!HD_POS 0", {0}, Hold::PositionClosed);
    release(opened, "hand_contact_off_endpoint");
    release(closed, "hand_unstable", Inject::Drift);
    release(closed, "hand_feedback_timeout", Inject::Drop);
    release(closed, "hand_query_send_failed", Inject::QueryFail);
    release(closed, "hand_disable_send_failed", Inject::WriteFail);
    release(closed, "hand_feedback_timeout", Inject::Expire);
    release(closed, "hand_feedback_changed", Inject::NewFrame);
    release(closed, "hand_interrupted", Inject::Stop);
    assert(hand.confirmedHold == Hold::None);
    hold("!HD_POS 0", {0}, Hold::PositionClosed);
    release(closed, "hand_interrupted", Inject::Resume);
    assert(hand.confirmedHold == Hold::None);
    hold("!HD_POS 0", {0}, Hold::PositionClosed);
    release(closed, "hand_hold_lost", Inject::RunningThenFinished);
    assert(hand.confirmedHold == Hold::Lost);
    begin();
    release({0, 0, 0, 2}, "hand_running");
    release({0, 0, 0, 0}, "hand_stopped");
    release({0, 0, 0, 3}, "hand_overload");
    release({0, 0, 0, 5}, "hand_uncalibrated");
    release({0, 1, 0, 4}, "hand_feedback_invalid");
    release({0, 1, 0, 1, 0}, "hand_feedback_invalid");
    release({0, 1, 0, 1, 0xa1}, "hand_safety_latched");
    release({0, 1, 0, 1, 0xa2}, "hand_reference_required");
    std::printf("J7 PASS cases=%u\n", cases);
}
