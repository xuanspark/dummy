// ============================================================================
//  ctrl_step.hpp —— CAN 步进电机节点抽象
// ----------------------------------------------------------------------------
//  - 定义 ref 主控侧访问 35/42 电机子板的高层接口
//  - 统一角度单位、减速比、方向反转和软限位边界
//  - 暴露 Fibre 调试接口，便于上位机实时读取和下发参数
// ============================================================================

#ifndef DUMMY_CORE_FW_CTRL_STEP_HPP
#define DUMMY_CORE_FW_CTRL_STEP_HPP

#include "fibre/protocol.hpp"
#include "can.h"

class CtrlStepMotor
{
public:
    bool QueryOnlineChecked();
    enum State
    {
        RUNNING,
        FINISH,
        STOP
    };


    const uint32_t CTRL_CIRCLE_COUNT = 200 * 256;

    CtrlStepMotor(CAN_HandleTypeDef* _hcan, uint8_t _id, bool _inverse = false, float _reduction = 1,
                  float _angleLimitMin = -180, float _angleLimitMax = 180);

    uint8_t nodeID;
    float angle = 0;
    float angleLimitMax;
    float angleLimitMin;
    uint32_t temperature = 0.0;
    bool inverseDirection;
    uint8_t reduction;
    State state = STOP;
    // 子板最近一次回调上报的堵转标志（35motor 的手爪拨码节点在 0x23 回包 byte[5] 填）
    volatile bool isStalled = false;
    // 0x23 回包第 8 字节（高 4 位为 0xA 时有效）：子板 CAN 安全看门狗锁存、手爪尚未重新定位。
    volatile bool safetyLatched = false;
    volatile bool positionUnreferenced = false;
    void StatusFlagsCallback(uint8_t flags)
    {
        if ((flags & 0xF0) != 0xA0) return;   // 旧固件没有该字节，保持默认值
        safetyLatched = (flags & 0x01) != 0;
        positionUnreferenced = (flags & 0x02) != 0;
    }
    // 最近一次整机/手爪使能指令发出的时刻；只信任此后收到的锁存状态，避免使能前的旧状态误报。
    volatile uint32_t enableTick = 0;

    void SetAngle(float _angle);
    bool SetAngleWithVelocityLimit(float _angle, float _vel, bool emergencyHold = false);
    // CAN Command
    bool SetEnable(bool _enable);
    void SetEnableTemp(bool _enable);
    void DoCalibration();
    bool SetCurrentSetPoint(float _val);
    void SetVelocitySetPoint(float _val);
    void SetPositionSetPoint(float _val);
    bool SetPositionWithVelocityLimit(float _pos, float _vel, bool emergencyHold = false);
    void SetNodeID(uint32_t _id);
    bool SetCurrentLimit(float _val);
    bool SetVelocityLimit(float _val);
    bool SaveAcceleration(float value);
    bool SetLimit(uint8_t parameter, float value);
    bool QueryLimit(uint8_t parameter);
    void LimitCallback(uint8_t parameter, float configured, float applied);
    volatile uint8_t limitReceivedMask = 0;
    volatile float limits[3] = {};
    volatile float appliedLimits[3] = {};
    void SetAcceleration(float _val);
    void SetDceKp(int32_t _val);
    void SetDceKv(int32_t _val);
    void SetDceKi(int32_t _val);
    void SetDceKd(int32_t _val);
    // 实时 CAN 查询 DCE 参数（发送请求，由回调更新 dceXxx）
    void QueryDceKp();
    void QueryDceKv();
    void QueryDceKi();
    void QueryDceKd();
    void QueryDceAll();   // 一次发4个请求
    // 回调（由 can_protocol.cpp 调用）
    void DceParamCallback(uint8_t paramId, int32_t value);
    // 查询结果（回调更新，外部读取）
    volatile int32_t dceKp = 0;
    volatile int32_t dceKv = 0;
    volatile int32_t dceKi = 0;
    volatile int32_t dceKd = 0;
    volatile bool    dceQueryDone = false;  // 标记本轮查询是否有回调
    volatile uint8_t dceReceivedMask = 0;
    volatile uint32_t lastAngleTick = 0;
    volatile uint32_t angleSequence = 0;
    volatile bool configQueryDone = false;
    volatile bool configSaved = false;
    void QueryConfigSaved();
    void ConfigSavedCallback(bool saved);

    // ---- 在线检测 ----
    void QueryOnline();                     // 发 CAN 探测帧
    void OnlineCallback();                  // 回调标记在线
    volatile bool isOnline = false;         // 当前在线状态
    volatile uint32_t lastResponseTick = 0; // 最近一次回调的 tick

    bool ApplyPositionAsHome();
    void SetEnableOnBoot(bool _enable);
    void SetEnableStallProtect(bool _enable);
    bool Reboot();
    uint32_t GetTemp();
    void EraseConfigs();

    void UpdateAngle();
    bool RequestAngle() { return Send(0x23); }
    void UpdateAngleCallback(float _pos, bool _isFinished, bool _isStalled = false);


    // Communication protocol definitions
    auto MakeProtocolDefinitions()
    {
        return make_protocol_member_list(
            make_protocol_ro_property("angle", &angle),
            make_protocol_function("get_temperature", *this, &CtrlStepMotor::GetTemp),
            make_protocol_function("update_angle", *this, &CtrlStepMotor::UpdateAngle)
        );
    }


private:
    CAN_HandleTypeDef* hcan;
    bool Send(uint8_t command, const void* value = nullptr, uint8_t save = 0);
};

#endif //DUMMY_CORE_FW_CTRL_STEP_HPP
