#pragma once

#include "hand_position.hpp"
#include <cstdint>

// 单独失能不改变动作的完成判据。只有已经完成的同一端点动作可以解释后续接触。
namespace HandRelease {
enum class Drive : uint8_t {
    Stopped = 0, Finished = 1, Running = 2, Overload = 3, Stall = 4, Uncalibrated = 5, Invalid = 255
};
enum class Hold : uint8_t { None, PositionClosed, PositionOpen, CurrentClosed, CurrentOpen, Lost };

inline Drive decode(bool finished, bool stalled, uint8_t raw, uint8_t flags)
{
    if ((flags & 0xf0) != 0xa0 || raw > uint8_t(Drive::Uncalibrated)) return Drive::Invalid;
    const auto state = static_cast<Drive>(raw);
    if (finished != (state == Drive::Finished) || (state == Drive::Stall && !stalled))
        return Drive::Invalid;
    return state;
}

inline bool open(Hold hold)
{
    return hold == Hold::PositionOpen || hold == Hold::CurrentOpen;
}

struct Samples {
    float low = 0, high = 0;
    unsigned count = 0;
    static constexpr unsigned required = 3;

    const char* check(Drive state, Hold hold, bool stalled, float angle, float error)
    {
        if (hold == Hold::Lost) return "hand_hold_lost";
        switch (state) {
            case Drive::Running: return "hand_running";
            case Drive::Stopped: return "hand_stopped";
            case Drive::Overload: return "hand_overload";
            case Drive::Uncalibrated: return "hand_uncalibrated";
            case Drive::Invalid: return "hand_feedback_invalid";
            case Drive::Stall:
                if (hold != Hold::PositionClosed && hold != Hold::PositionOpen)
                    return "hand_stalled";
                break;
            case Drive::Finished:
                if (!stalled && (hold == Hold::CurrentClosed || hold == Hold::CurrentOpen))
                    return "hand_contact_lost";
                if (stalled && hold != Hold::CurrentClosed && hold != Hold::CurrentOpen)
                    return "hand_contact_unconfirmed";
                break;
        }
        if (!std::isfinite(angle)) return "hand_feedback_invalid";
        if (hold != Hold::None && !HandPosition::withinEndpoint(open(hold) ? 100 : 0, error))
            return "hand_contact_off_endpoint";
        if (!count) low = high = angle;
        low = std::fmin(low, angle);
        high = std::fmax(high, angle);
        if (high - low > 0.2f) return "hand_unstable";
        ++count;
        return nullptr;
    }
};
}
