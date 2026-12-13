#pragma once
#include <cstdint>
#include <cstring>
#include "../../dummy/dummy-ref-core-fw/Bsp/communication/angle_requests.hpp"

// 仅为主机回归替代硬件，直接编译生产代码中的 CAN 分发函数。
enum { CAN1 = 1, CAN2 = 2, CAN_ID_STD = 0, CAN_RTR_DATA = 0, DISABLE = 0 };
struct CAN_TxHeaderTypeDef { unsigned StdId, ExtId, IDE, RTR, DLC, TransmitGlobalTime; };
using CAN_RxHeaderTypeDef = CAN_TxHeaderTypeDef;
struct Bus { int Instance = CAN1; };
struct CAN_context { Bus* handle; AngleRequests angles; };
struct Motor {
    float angle = 0;
    int temperature = 0;
    bool stalled = false;
    void UpdateAngleCallback(float v, bool, bool s = false) { angle = v; stalled = s; }
    void OnlineCallback() {}
    void StatusFlagsCallback(int) {}
    void ConfigSavedCallback(bool) {}
    void LimitCallback(int, float, float) {}
    void DceParamCallback(int, int) {}
};
struct DummyRobot {
    int canRxTotal = 0, canDroppedFrames = 0, updates = 0;
    Motor motors[8], *motorJ[8], *hand2 = &motors[7];
    float current[7] = {};
    DummyRobot() { for (int n=1; n<=7; ++n) motorJ[n] = &motors[n]; }
    void UpdateJointAnglesCallback() {
        ++updates;
        for (int n=1; n<=6; ++n) current[n] = motorJ[n]->angle;
    }
};
