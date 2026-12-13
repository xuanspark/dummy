#include "../dummy/dummy-ref-core-fw/Robot/instances/rgb_memory.hpp"
#include <array>
#include <cassert>

using namespace RgbMemory;
struct Storage {
    std::array<uint32_t, end / 4> words{};
    int writes = 0;
    bool corrupt = false;
    uint32_t read(uint32_t pos) const { return words.at(pos / 4); }
    bool append(uint32_t pos, uint32_t value) {
        assert(read(pos) == blank);
        ++writes;
        words[pos / 4] = corrupt ? 0xa55a : value;
        return true;
    }
    bool compact(uint32_t value) {
        for (auto i = first; i < end; i += 4) words[i / 4] = blank;
        return append(first, value);
    }
};

int main()
{
    Storage s;
    s.words.fill(blank);
    s.words[0] = 0xffff0102;
    s.words[8] = 0x48414e44;
    const auto previous = s.words;
    auto boot = [&]() { return load([&](uint32_t pos) { return s.read(pos); }); };
    assert(boot().enabled);
    assert(store(s, false, false) == Result::Saved && !boot().enabled);
    assert(store(s, false, false) == Result::Saved && s.writes == 1);
    s.corrupt = true;
    assert(store(s, true, false) == Result::Failed && !boot().enabled);
    s.corrupt = false;
    assert(store(s, true, false) == Result::Saved && boot().enabled);
    while (boot().next < end) assert(store(s, !boot().enabled, false) == Result::Saved);
    const auto old = boot().enabled;
    assert(store(s, !old, false) == Result::DisableFirst && boot().enabled == old);
    assert(store(s, !old, true) == Result::Saved && boot().enabled != old);
    for (auto i = 0u; i < first / 4; ++i) assert(s.words[i] == previous[i]);
}
