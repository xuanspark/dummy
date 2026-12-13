#pragma once
#include <cmath>

namespace HandPosition {
// 端点与中间位置使用同一精度，端点另设有界的稳定确认窗口。
inline bool interior(float percent) { return percent > 0 && percent < 100; }

inline bool within(float percent, float error)
{
    return percent >= 0 && percent <= 100 && std::fabs(error) <= 0.2f;
}

struct Confirmation {
    unsigned count = 0;
    bool updateOpenHold(float error, bool freshFinished, bool contact)
    {
        return update(100, error, freshFinished && contact);
    }
    bool update(float percent, float error, bool freshFinished)
    {
        if (!freshFinished || !within(percent, error)) count = 0;
        else if (count < 3) ++count;
        return count == 3;
    }
};
}
