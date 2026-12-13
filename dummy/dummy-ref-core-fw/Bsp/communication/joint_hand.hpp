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
    // 先把开度量化到百分之一，再取补数，避免两个方向分别舍入。
    const float percent = (angle - closed) * 100 / stroke;
    const int openedUnits = int(fmaxf(0, fminf(100, percent)) * 100 + 0.5f);
    const int units = state == 1 ? openedUnits : 10000 - openedUnits;
    std::snprintf(out, sizeof(out), "H:%d:", state);
    std::snprintf(out + 4, sizeof(out) - 4, "%d.%02d", units / 100, units % 100);
}
}
