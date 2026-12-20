#pragma once

#include <cerrno>
#include <cmath>
#include <cstdlib>

namespace MotionParser {

// 逐项读取，不创建整行副本，也不进入浮点 scanf 的大栈帧。
inline bool ReadNumber(const char*& cursor, float& value)
{
    char* end = nullptr;
    errno = 0;
    value = std::strtof(cursor, &end);
    if (end == cursor || errno == ERANGE || !std::isfinite(value)) return false;
    cursor = end;
    return true;
}

// 入口校验、队列执行和模式 2 替换共用同一语法；省略速度时保留调用方默认值。
inline bool Parse(const char* command, float (&joints)[6], float& speed,
                  int* action = nullptr, int* amount = nullptr)
{
    if (action) *action = -1;
    if (amount) *amount = -1;
    if (!command || (command[0] != '&' && command[0] != '@' && command[0] != '>')) return false;
    const char* cursor = command + 1;
    for (int index = 0; index < 6; ++index) {
        if (!ReadNumber(cursor, joints[index])) return false;
        if (index < 5) {
            if (*cursor != ',') return false;
            ++cursor;
        }
    }
    if (*cursor == ',') {
        ++cursor;
        // 仅 & 的八字段格式带动作码。旧七字段中的 1、2 仍然是速度。
        const char* field = cursor;
        if (!ReadNumber(cursor, speed)) return false;
        if (*cursor == ',' || *cursor == ':') {
            if (!action || (*command != '&' && *command != '@') || cursor != field + 1 || *field < '0' || *field > '2')
                return false;
            if (*cursor == ':') {
                if (!amount || *field == '2') return false;
                ++cursor;
                const char* start = cursor;
                int value = 0;
                while (*cursor >= '0' && *cursor <= '9') {
                    value = value * 10 + (*cursor++ - '0');
                    if (value > 100 || cursor - start > 3) return false;
                }
                if (cursor == start || *cursor != ',') return false;
                *amount = value;
            }
            ++cursor;
            if (!ReadNumber(cursor, speed)) return false;
            *action = *field - '0';
        }
    }
    return *cursor == '\0' && std::isfinite(speed) && speed > 0 && speed <= 100 &&
           (!action || *action < 0 || speed >= 0.01f);
}

inline bool ParsePercent(const char* text, float& percent)
{
    if (!text || !ReadNumber(text, percent)) return false;
    return *text == '\0' && percent >= 0 && percent <= 100;
}

}
