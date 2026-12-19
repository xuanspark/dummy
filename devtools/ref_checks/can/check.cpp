#include "common_inc.h"
#include <cstdio>
#include <initializer_list>

#ifdef NDEBUG
#error "需要启用断言运行 CAN 回归"
#endif

static TestMotor motor(&hcan1, 7);

static void complete(unsigned slot = 0) {
    assert(!irqMask);
    CAN1->TSR |= CAN_TSR_TME0 << slot;
    if (slot == 0) HAL_CAN_TxMailbox0CompleteCallback(&hcan1);
    if (slot == 1) HAL_CAN_TxMailbox1CompleteCallback(&hcan1);
    if (slot == 2) HAL_CAN_TxMailbox2CompleteCallback(&hcan1);
}

static void reply(unsigned rtr = CAN_RTR_DATA, unsigned length = 8, uint8_t finished = 1, uint8_t stall = 0) {
    CAN_RxHeaderTypeDef header{(motor.nodeID << 7u) | 0x23u, 0, CAN_ID_STD, rtr, length, 0};
    uint8_t bytes[8] = {0, 0, 0, 0, finished, stall, 1, 0xA0};
    OnCanMessage(&can1Ctx, &header, bytes);
}

// 测试底层命令的应答开关；0x06 的后四字节是时间，取接近 1 的合法浮点数。
static bool sendData(uint32_t cmd, uint8_t ack = 0) {
    CAN_TxHeaderTypeDef header{(motor.nodeID << 7u) | cmd, 0, CAN_ID_STD, CAN_RTR_DATA, 8, 0};
    uint8_t bytes[8] = {};
    bytes[4] = ack;
    if (cmd == 0x06) { bytes[6] = 0x80; bytes[7] = 0x3f; }
    return CanSendMessage(&can1Ctx, bytes, &header);
}

static void replay() {
    // 复现旧版离线记录：首帧提交、未应答时查询、应答后再次查询。
    for (unsigned cmd : {0x23, 0x07, 0x05, 0x06}) {
        const auto before = submitted, merged = can1Ctx.angles.merged;
        for (unsigned n = 1; n <= 7; ++n) {
            motor.nodeID = n;
            dummy.motorJ[n] = &motor;
            if (cmd == 0x23) motor.UpdateAngle();
            if (cmd == 0x07) assert(motor.SetPositionWithVelocityLimit(0, 1));
            if (cmd == 0x05) motor.SetPositionSetPoint(0);
            if (cmd == 0x06) assert(sendData(cmd, 1));
            assert(lastFrame.StdId == ((n << 7) | cmd));
            assert(lastFrame.RTR == (cmd == 0x23 ? CAN_RTR_REMOTE : CAN_RTR_DATA));
            complete();
            const auto count = submitted, seq = motor.angleSequence;
            assert(motor.RequestAngle() && submitted == count && permits1 == 1);
            reply();
            assert(motor.angleSequence == seq + 1);
            assert(motor.QueryOnlineChecked() && submitted == count + 1);
            assert(lastFrame.RTR == CAN_RTR_REMOTE && lastFrame.DLC == 8 && lastFrame.IDE == CAN_ID_STD);
            complete();
            reply();
            assert(motor.isOnline);
        }
        assert(can1Ctx.angles.merged - merged == 7 && submitted - before == 14);
        std::printf("first=0x%02x merged=7/7 tx=14\n", cmd);
    }
    for (unsigned cmd : {0x03, 0x04, 0x05, 0x06}) {
        const auto before = submitted;
        assert(sendData(cmd));
        complete();
        assert(motor.RequestAngle() && submitted == before + 2);
        complete();
        reply();
    }
}

static void interleave() {
    failSubmit = true;
    assert(!motor.SetPositionWithVelocityLimit(0, 1) && permits1 == 1);
    failSubmit = false;
    const auto before = submitted, seq = motor.angleSequence;
    assert(motor.RequestAngle() && submitted == before + 1);
    complete();
    reply(CAN_RTR_REMOTE);
    reply(CAN_RTR_DATA, 7);
    reply(CAN_RTR_DATA, 8, 2);
    reply(CAN_RTR_DATA, 8, 1, 2);
    assert(motor.angleSequence == seq && motor.RequestAngle() && submitted == before + 1);
    assert(motor.SetPositionWithVelocityLimit(0, 1) && submitted == before + 2);
    complete();
    reply();
    assert(motor.RequestAngle() && submitted == before + 2);
    reply();
    reply(); // 重复回复不得影响下一批
    assert(motor.RequestAngle() && submitted == before + 3);
    complete();
    reply();

    // 计时回绕及丢包：连续运动不能无限延长最早请求的合并窗口。
    nowMs = UINT32_MAX - 5;
    assert(motor.RequestAngle());
    complete();
    nowMs += AngleRequests::timeoutMs - 1;
    assert(motor.SetPositionWithVelocityLimit(0, 1));
    complete();
    const auto count = submitted;
    assert(motor.RequestAngle() && submitted == count);
    ++nowMs;
    assert(motor.RequestAngle() && submitted == count + 1);
    complete();
    assert(motor.RequestAngle() && submitted == count + 2);
    complete();
    reply(); // 迟到一帧不能把新批次全部清掉
    assert(motor.RequestAngle() && submitted == count + 3);
    complete();
    reply();
    reply();
    reply();
}

static void mailboxEvents() {
    // 普通帧占用邮箱 0，急停由邮箱 1 发出。急停完成不能释放普通帧的令牌。
    assert(sendData(0x03));
    dummy.robotState = DummyRobot::STATE_EMERGENCY_STOP;
    ++dummy.stopEpoch;
    mailbox = 1;
    assert(sendData(0x04));
    complete(1);
    assert(!permits1);
    CAN1->TSR |= CAN_TSR_TME0;
    HAL_CAN_TxMailbox0AbortCallback(&hcan1);
    assert(permits1 == 1);
    assert(!motor.SetAngleWithVelocityLimit(0, 1));
    assert(motor.SetAngleWithVelocityLimit(0, 1, true));
    complete(1);
    reply();

    // 旧普通帧已完成但中断未处理，同一邮箱先被急停抢占。
    dummy.robotState = DummyRobot::STATE_NORMAL;
    mailbox = 0;
    assert(sendData(0x03));
    CAN1->TSR |= CAN_TSR_TME0;
    dummy.robotState = DummyRobot::STATE_EMERGENCY_STOP;
    ++dummy.stopEpoch;
    assert(sendData(0x04) && permits1 == 1);
    complete();
    dummy.robotState = DummyRobot::STATE_NORMAL;
    assert(sendData(0x03));
    HAL_CAN_TxMailbox0AbortCallback(&hcan1); // 新帧仍忙时，旧回调不得提前放行
    assert(!permits1);
    complete();

    // 非终态告警保留令牌；终态错误只回收本邮箱，不能软件重发旧帧。
    mailbox = 2;
    assert(sendData(0x03));
    hcan1.ErrorCode = HAL_CAN_ERROR_EWG | HAL_CAN_ERROR_EPV;
    HAL_CAN_ErrorCallback(&hcan1);
    assert(!permits1);
    hcan1.ErrorCode = HAL_CAN_ERROR_TX_TERR1;
    HAL_CAN_ErrorCallback(&hcan1);
    assert(!permits1);
    CAN1->TSR |= CAN_TSR_TME2;
    hcan1.ErrorCode = HAL_CAN_ERROR_TX_ALST2;
    HAL_CAN_ErrorCallback(&hcan1);
    assert(permits1 && !CAN1->sTxMailBox[2].TIR);
    assert(sendData(0x03));
    CAN1->TSR |= CAN_TSR_TME2;
    hcan1.ErrorCode = HAL_CAN_ERROR_TX_TERR2;
    HAL_CAN_ErrorCallback(&hcan1);
    assert(permits1);

    // 等待信号量期间发生急停并恢复，旧运动不得继续发送。
    duringAcquire = [] { ++dummy.stopEpoch; };
    assert(!motor.SetPositionWithVelocityLimit(0, 1));
    duringAcquire = nullptr;
    assert(permits1 == 1 && permits2 == 1 && !irqMask);
}

int main() {
    dummy.hand2 = &motor;
    assert(StartCanServer(CAN1));
    replay();
    interleave();
    mailboxEvents();
    std::puts("CAN PASS");
}
