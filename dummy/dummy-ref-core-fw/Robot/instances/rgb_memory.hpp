#pragma once

#include <cstdint>

namespace RgbMemory {
// 保留旧模式、历史配置和手爪标定；每次仅向空白位置追加一个完整标记。
constexpr uint32_t first = 0x40;
constexpr uint32_t end = 0x400;
constexpr uint32_t on = 0x5247a55a;
constexpr uint32_t off = 0x52475aa5;
constexpr uint32_t blank = 0xffffffff;

struct State {
    bool enabled = true;
    uint32_t next = first;
};

template<class Read>
State load(Read read)
{
    State state;
    for (uint32_t pos = first; pos < end; pos += 4) {
        const auto value = read(pos);
        if (value == blank) continue;
        state.next = pos + 4;
        if (value == on || value == off) state.enabled = value == on;
    }
    return state;
}

enum class Result { Saved, DisableFirst, Failed };

template<class Storage>
Result store(Storage& storage, bool enabled, bool canErase)
{
    const auto state = load([&](uint32_t pos) { return storage.read(pos); });
    if (state.enabled == enabled) return Result::Saved;
    const bool full = state.next == end;
    if (full && !canErase) return Result::DisableFirst;
    const uint32_t value = enabled ? on : off;
    if (!(full ? storage.compact(value) : storage.append(state.next, value))) return Result::Failed;
    return storage.read(full ? first : state.next) == value ? Result::Saved : Result::Failed;
}
}
