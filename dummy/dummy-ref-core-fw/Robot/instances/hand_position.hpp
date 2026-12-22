#pragma once
#include <cmath>

namespace HandPosition {
// 闭合端允许少量机械接触误差；张开端保持原有端点边界。
constexpr float kClosedEndpointToleranceDeg = 1.10f;
constexpr float kOpenEndpointToleranceDeg = 1.0f;
// 张开后降电流保持允许机械回弹，单独使用与现场误差匹配的边界。
constexpr float kOpenHoldToleranceDeg = 1.10f;

// 端点与中间位置使用同一精度，端点另设有界的稳定确认窗口。
inline bool interior(float percent) { return percent > 0 && percent < 100; }

inline bool within(float percent, float error)
{
    return percent >= 0 && percent <= 100 && std::fabs(error) <= 0.2f;
}

inline float endpointTolerance(float percent)
{
    return percent == 0 ? kClosedEndpointToleranceDeg : kOpenEndpointToleranceDeg;
}

inline bool withinEndpoint(float percent, float error)
{
    return (percent == 0 || percent == 100) && std::fabs(error) <= endpointTolerance(percent);
}

// 接触时严格核对标定值；首次定位只允许按整圈找回多圈偏移。
inline bool openOffset(float error, float turn, bool referenced, float& offset)
{
    if (!std::isfinite(error) || !std::isfinite(turn) || turn <= 0) return false;
    offset = referenced ? 0 : std::round(error / turn) * turn;
    // 已建立参考后，开端点存在机械接触回差，使用端点容差；首次整圈校正仍使用位置精度。
    // 首次参考仍按整圈偏移校正，但端点机械回差使用端点容差，避免正常接触被误判。
    return referenced ? withinEndpoint(100, error) : withinEndpoint(100, error - offset);
}

// 降电流后的机械回弹与位置模式的目标误差分开。须持续接触且读数稳定。
inline bool inHoldRange(float error)
{
    return error >= -kOpenHoldToleranceDeg && error <= kOpenHoldToleranceDeg;
}

struct Confirmation {
    unsigned count = 0;
    float low = 0, high = 0;
    bool updateOpenHold(float error, bool freshFinished, bool contact)
    {
        if (!freshFinished || !contact || !inHoldRange(error)) {
            count = 0;
            return false;
        }
        if (!count) low = high = error;
        low = std::fmin(low, error);
        high = std::fmax(high, error);
        if (high - low > 0.2f) {
            low = high = error;
            count = 0;
        }
        if (count < 6) ++count;
        return count == 6;
    }
    bool update(float percent, float error, bool freshFinished)
    {
        if (!freshFinished || !within(percent, error)) count = 0;
        else if (count < 3) ++count;
        return count == 3;
    }
    bool updateEndpoint(float percent, float error, bool freshFinished)
    {
        if (!freshFinished || !withinEndpoint(percent, error)) count = 0;
        else if (count < 3) ++count;
        return count == 3;
    }
};
}
