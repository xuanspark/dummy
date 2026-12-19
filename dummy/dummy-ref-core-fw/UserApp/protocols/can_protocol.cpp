// ============================================================================
//  can_protocol.cpp —— ref 主控 CAN 回包分发
// ----------------------------------------------------------------------------
//  - 解码电机子板的标准帧回包并更新对应 CtrlStepMotor 状态
//  - 处理角度、DCE 参数、在线心跳、运动完成等实时反馈
//  - 该文件只消费子板回包，主动下发命令由 CtrlStepMotor 封装完成
// ============================================================================

#include "common_inc.h"


// Used for response CAN message.
static CAN_TxHeaderTypeDef txHeader =
    {
        .StdId = 0,
        .ExtId = 0,
        .IDE = CAN_ID_STD,
        .RTR = CAN_RTR_DATA,
        .DLC = 8,
        .TransmitGlobalTime = DISABLE
    };

extern DummyRobot dummy;

void OnCanMessage(CAN_context* canCtx, CAN_RxHeaderTypeDef* rxHeader, uint8_t* data)
{
    // Common CAN message callback, uses ID 32~0x7FF.
    if (canCtx->handle->Instance == CAN1)
    {
        uint8_t id = rxHeader->StdId >> 7; // 4Bits ID & 7Bits Msg
        uint8_t cmd = rxHeader->StdId & 0x7F; // 4Bits ID & 7Bits Msg

        dummy.canRxTotal++;

        // 节点 ID 边界过滤：id=0 为广播保留，id>7 为非法帧，均丢弃
        if (id == 0 || id > 7)
        {
            dummy.canDroppedFrames++;
            return;
        }

        if (cmd == 0x23) {
            uint32_t bits;
            memcpy(&bits, data, sizeof(bits));
            if (rxHeader->IDE != CAN_ID_STD || rxHeader->RTR != CAN_RTR_DATA ||
                rxHeader->DLC != 8 || !dummy.motorJ[id] || (bits & 0x7f800000u) == 0x7f800000u ||
                data[4] > 1 || (id == 7 && (!dummy.hand2 || data[5] > 1))) {
                ++dummy.canDroppedFrames;
                return;
            }
            float position;
            memcpy(&position, &bits, sizeof(position));
            auto* motor = dummy.motorJ[id];
            motor->StatusFlagsCallback(data[7]);
            // 35 手爪的原始状态与 REF 的完成位不是同一个枚举，不能强制转换。
            if (id == 7) dummy.hand2->OnHandStatus(data[4], data[5], data[6], data[7]);
            motor->UpdateAngleCallback(position, data[4], id == 7 && data[5]);
            motor->OnlineCallback();
            // 运动判断直接使用六轴坐标，不能等上位机下一次查询才刷新。
            if (id <= 6) dummy.UpdateJointAnglesCallback();
            canCtx->angles.complete(id);
            return;
        }
        if (cmd >= 0x2c && cmd <= 0x2e) {
            if (rxHeader->DLC != 8 || !dummy.motorJ[id]) { ++dummy.canDroppedFrames; return; }
            float configured, applied;
            memcpy(&configured, data, 4); memcpy(&applied, data + 4, 4);
            dummy.motorJ[id]->LimitCallback(cmd - 0x2c, configured, applied);
            return;
        }
        // id == 7：手爪节点
        if (id == 7)
        {
            if (dummy.hand2 == nullptr)
                return;  // 手爪未初始化，丢弃
            switch (cmd)
            {
                case 0x2b:
                    dummy.hand2->ConfigSavedCallback(data[0] != 0);
                    break;
                case 0x25:
                    memcpy(&dummy.hand2->temperature, data, sizeof(uint32_t));
                    dummy.hand2->OnlineCallback();
                    break;
                case 0x27:
                case 0x28:
                case 0x29:
                case 0x2A:
                    dummy.hand2->DceParamCallback(cmd, *(int32_t*)(data));
                    break;
                default:
                    break;
            }
            return;
        }

        // id == 1~6：关节电机节点
        /*----------------------- ↓ Add Your CAN1 Packet Protocol Here ↓ ------------------------*/
        switch (cmd)
        {
            case 0x2b:
                dummy.motorJ[id]->ConfigSavedCallback(data[0] != 0);
                break;
            case 0x25:
                 memcpy(&dummy.motorJ[id]->temperature, data, sizeof(uint32_t));
                 dummy.motorJ[id]->OnlineCallback();
                break;
            case 0x27:
            case 0x28:
            case 0x29:
            case 0x2A:
                dummy.motorJ[id]->DceParamCallback(cmd, *(int32_t*)(data));
                break;
            default:
                break;
        }

        dummy.UpdateJointAnglesCallback();

    } else if (canCtx->handle->Instance == CAN2)
    {
        /*----------------------- ↓ Add Your CAN2 Packet Protocol Here ↓ ------------------------*/
    }
    /*----------------------- ↑ Add Your Packet Protocol Here ↑ ------------------------*/
}
