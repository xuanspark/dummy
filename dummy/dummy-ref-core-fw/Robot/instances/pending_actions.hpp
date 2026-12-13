#pragma once
#include <cstdint>

// 按故障代次隔离等待执行的动作。关闭从成功入队到终态回执前保持独占。
struct PendingActions {
    volatile uint32_t generation = 0;
    volatile bool closing = false;
    void fault() { ++generation; }
    bool cancelled(uint32_t ticket) const { return generation != ticket; }
    bool blocked(bool enabled, bool close) const { return closing || (close && !enabled); }
    void accepted(bool close) { if (close) closing = true; }
    void complete(bool close) { if (close) closing = false; }
};
