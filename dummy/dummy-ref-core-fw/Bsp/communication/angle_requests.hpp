#pragma once
#include <stdint.h>

// 调用者在发送临界区或接收中断内访问。只合并在途请求，不存储角度。
class AngleRequests {
    struct Window {
        uint32_t first = 0;
        uint8_t pending = 0;
        bool uncertain = false;
    } nodes[8];

    // 运动与查询没有事务号。以首个请求为界，后续运动不能延长合并窗口。
    void expire(Window& w, uint32_t now) {
        if (!w.pending || now - w.first < timeoutMs) return;
        expired += w.pending;
        w.pending = 0;
        w.uncertain = true;
    }
public:
    // 小于手爪查询的 40 ms 等待窗口，丢失应答后允许下一次轮询重试。
    static constexpr uint32_t timeoutMs = 10;
    volatile uint32_t merged = 0;
    volatile uint32_t expired = 0;

    bool join(uint8_t node, uint32_t now) {
        if (node == 0 || node > 7) return false;
        auto& w = nodes[node];
        expire(w, now);
        if (!w.pending || w.uncertain) return false;
        ++merged;
        return true;
    }
    void submitted(uint8_t node, uint32_t now) {
        if (node == 0 || node > 7) return;
        auto& w = nodes[node];
        expire(w, now);
        if (!w.pending) w.first = now;
        if (w.pending < UINT8_MAX) ++w.pending;
    }
    void complete(uint8_t node) {
        if (node == 0 || node > 7) return;
        auto& w = nodes[node];
        if (w.pending) --w.pending;
        // 丢包后应答可能迟到。在这一批排空前不再合并，宁可主动读，不能只等旧回复。
        if (!w.pending) w.uncertain = false;
    }
};
