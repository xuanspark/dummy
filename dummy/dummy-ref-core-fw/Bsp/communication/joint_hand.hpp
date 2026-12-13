#pragma once
#include "fixed_format.hpp"

namespace JointHand {
inline void format(char (&out)[16], int state, float angle, float closed, float opened, bool valid)
{
    const float stroke = opened - closed;
    if (!valid || !std::isfinite(angle) || !std::isfinite(stroke) || std::fabs(stroke) <= 1) {
        std::snprintf(out, sizeof(out), "H:%d:NA", state == 1 ? 1 : 0);
        return;
    }
    if (state == 2) {
        std::strcpy(out, "H:2");
        return;
    }
    const float percent = (angle - closed) * 100 / stroke;
    std::snprintf(out, sizeof(out), "H:%d:", state);
    FormatFixed(out + 4, sizeof(out) - 4, fmaxf(0, fminf(100, percent)), 2);
}
}
