#pragma once

#include <cmath>

namespace GroupAction {
// 比例以整段标定行程为基准，关度与开度互补。
inline int opening(int action, int amount)
{
    return action == 2 ? -1 : action == 1 ? amount : 100 - amount;
}

// 使用标定端点、动作方向和接触信号，不能从中间开度猜测夹持。
inline int feedback(float angle, float closed, float opened, bool contact, bool closing)
{
    if (!std::isfinite(angle) || !std::isfinite(closed) || !std::isfinite(opened) ||
        std::fabs(opened - closed) <= 10) return -1;
    const float offset = opened > closed ? angle - closed : closed - angle;
    const float span = std::fabs(opened - closed);
    if (offset < -5 || offset > span + 5) return -1;
    if (offset <= 5) return 0;
    if (offset >= span - 5) return 1;
    return contact && closing ? 2 : -1;
}

inline bool matches(int action, int actual)
{
    return action >= 0 && action <= 2 && (action == actual || (action == 2 && actual == 0));
}
}
