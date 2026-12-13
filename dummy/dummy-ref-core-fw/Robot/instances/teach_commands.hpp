#pragma once

#include <cstring>

namespace TeachCommands {
// 只分类命令；角度、速度和开度仍由协议层及运动层各自校验。
inline bool isSwitch(const char* text)
{
    return text && (!std::strcmp(text, "!TEACH_ON") || !std::strcmp(text, "!TEACH_DRAG") ||
                    !std::strcmp(text, "!TEACH_EDIT") || !std::strcmp(text, "!TEACH_OFF"));
}

inline bool isPoint(const char* text)
{
    return text && ((text[0] == '&' && text[1]) || !std::strcmp(text, "!HD_O") ||
                    !std::strcmp(text, "!HD_C") || (!std::strncmp(text, "!HD_POS ", 8) && text[8]));
}

inline bool allowed(const char* text, bool editing, bool enabled, bool homed, bool tuning)
{
    // ON 是从普通状态进入的兼容入口，不能用它在编辑期间直接失能。
    if (isSwitch(text)) return std::strcmp(text, "!TEACH_ON") != 0;
    return editing && enabled && homed && !tuning && isPoint(text);
}
}
