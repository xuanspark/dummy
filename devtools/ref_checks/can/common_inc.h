#pragma once
#include "communication.hpp"
#include "ctrl_step.hpp"

// 只模拟机器人外层授权与节点表，报文生成、接收、合并及邮箱处理均使用生产代码。
inline uint64_t serialNumber = 0;
struct TestMotor : CtrlStepMotor {
    using CtrlStepMotor::CtrlStepMotor;
    void OnHandStatus(uint8_t, uint8_t, uint8_t, uint8_t) {}
};
struct DummyRobot {
    enum { STATE_NORMAL, STATE_EMERGENCY_STOP } robotState = STATE_NORMAL;
    uint32_t stopEpoch = 0, canRxTotal = 0, canDroppedFrames = 0;
    CtrlStepMotor* motorJ[8] = {};
    TestMotor* hand2 = nullptr;
    void UpdateJointAnglesCallback() {}
    bool CanTransmit(uint8_t command, const uint8_t*, bool hold = false) const {
        return robotState == STATE_NORMAL || command == 0x23 || command == 0x04 ||
               command == 0x01 || (command == 0x07 && hold);
    }
};
inline DummyRobot dummy;
