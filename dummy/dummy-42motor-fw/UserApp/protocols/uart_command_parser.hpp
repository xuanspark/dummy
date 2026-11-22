// ============================================================================
//  uart_command_parser.hpp —— 子板 UART 调试指令的严格解析
// ----------------------------------------------------------------------------
//  - 只接受完整的一行：前缀 c / v / p + 一个十进制数 + 换行（\n 或 \r\n）
//  - 数值必须完整解析、有限且在范围内（与 CAN 指令的上限一致）
//  - 不符合格式的输入（例如浮空串口引脚收到的噪声）一律丢弃，不执行任何动作
//  - 35 与 42 子板工程各保留一份相同的文件
// ============================================================================
#ifndef UART_COMMAND_PARSER_HPP
#define UART_COMMAND_PARSER_HPP

#include <stdint.h>
#include <stdlib.h>
#include <string.h>

namespace UartCommand {

constexpr uint16_t MAX_LENGTH = 32;

// 位模式判断有限值，不受 Release 快速数学优化影响。
inline bool IsFinite(float value)
{
    uint32_t bits;
    memcpy(&bits, &value, sizeof(bits));
    return (bits & 0x7f800000u) != 0x7f800000u;
}

// 解析成功返回 true，并给出指令字符和数值；任何格式问题都返回 false。
inline bool Parse(const uint8_t* data, uint16_t length, char& command, float& value)
{
    if (!data || length < 3 || length > MAX_LENGTH) return false;
    if (data[length - 1] != '\n') return false;
    uint16_t end = length - 1;
    if (end > 0 && data[end - 1] == '\r') --end;
    if (end < 2) return false;

    command = static_cast<char>(data[0]);
    float bound;
    if (command == 'c') bound = 3.3f;           // 电流，单位 A
    else if (command == 'v') bound = 30.0f;     // 速度，单位 r/s
    else if (command == 'p') bound = 40000.0f;  // 位置，单位 圈
    else return false;

    // 数字部分只允许数字、正负号和小数点，拒绝空格、字母和其他控制字符。
    char text[MAX_LENGTH + 1] = {};
    const uint16_t digits = end - 1;
    for (uint16_t i = 0; i < digits; ++i) {
        const uint8_t ch = data[i + 1];
        const bool allowed = (ch >= '0' && ch <= '9') || ch == '-' || ch == '+' || ch == '.';
        if (!allowed) return false;
        text[i] = static_cast<char>(ch);
    }

    char* parsedEnd = nullptr;
    value = strtof(text, &parsedEnd);
    if (parsedEnd == text || *parsedEnd != '\0') return false;
    if (!IsFinite(value) || value < -bound || value > bound) return false;
    return true;
}

}

#endif
