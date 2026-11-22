// ============================================================================
//  interface_uart.cpp —— 42 子板 UART 调试命令
// ----------------------------------------------------------------------------
//  - 由 USART RX 中断中调本函数，简易 ASCII 协议（前缀字符 + 浮点数字）：
//      "c<x>" → 设电流（A）
//      "v<x>" → 设速度（r/s）
//      "p<x>" → 设位置（圈）
//  - 主要用于现场调试 / 厂校；正式工作通信走 CAN 总线
// ============================================================================
#include "common_inc.h"
#include "configurations.h"
#include <string.h>
#include <stdlib.h>
#include "uart_command_parser.hpp"

extern Motor motor;

// UART RX 入口。_data 为 DMA 接收缓冲，_len 为本次收到的字节数。
// 只执行格式完整的一行指令；接收脚噪声等乱码直接丢弃，不回复也不动作。
void OnUartCmd(uint8_t* _data, uint16_t _len)
{
    char command = 0;
    float value = 0;
    if (!UartCommand::Parse(_data, _len, command, value))
        return;
    switch (command)
    {
        case 'c':   // 设电流（单位 A）
            if (motor.controller->modeRunning != Motor::MODE_COMMAND_CURRENT)
                motor.controller->SetCtrlMode(Motor::MODE_COMMAND_CURRENT);
            motor.controller->SetCurrentSetPoint((int32_t) (value * 1000));
            break;
        case 'v':   // 设速度（单位 r/s）
            if (motor.controller->modeRunning != Motor::MODE_COMMAND_VELOCITY)
            {
                motor.config.motionParams.ratedVelocity = boardConfig.velocityLimit;
                motor.controller->SetCtrlMode(Motor::MODE_COMMAND_VELOCITY);
            }
            motor.controller->SetVelocitySetPoint(
                (int32_t) (value * (float) motor.MOTOR_ONE_CIRCLE_SUBDIVIDE_STEPS));
            break;
        case 'p':   // 设位置（单位 圈）
            if (motor.controller->modeRunning != Motor::MODE_COMMAND_POSITION)
                motor.controller->requestMode = Motor::MODE_COMMAND_POSITION;
            motor.controller->SetPositionSetPoint(
                (int32_t) (value * (float) motor.MOTOR_ONE_CIRCLE_SUBDIVIDE_STEPS));
            break;
        default:
            break;
    }
}

