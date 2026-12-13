#pragma once
#include <cmath>

namespace HandPosition {
// 机械端点保留原容差，避免为了消除末端余量而持续顶压。
inline bool interior(float percent) { return percent > 0 && percent < 100; }

inline bool within(float percent, float error)
{
    return std::fabs(error) <= (interior(percent) ? 0.2f : 1.0f);
}

struct Confirmation {
    unsigned count = 0;
    bool update(float percent, float error, bool freshFinished)
    {
        if (!freshFinished || !within(percent, error)) count = 0;
        else if (count < 3) ++count;
        return count == 3;
    }
};
}
