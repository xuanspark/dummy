#pragma once
#include <stdint.h>

// 调用者在发送临界区或接收中断内访问。只合并在途请求，不存储角度。
class AngleRequests {
    uint32_t sentAt[8] = {};
    uint8_t pending = 0;
public:
    // 小于手爪查询的 40 ms 等待窗口，丢失应答后允许下一次轮询重试。
    static constexpr uint32_t timeoutMs = 10;
    volatile uint32_t merged = 0;
    volatile uint32_t expired = 0;

    bool join(uint8_t node, uint32_t now) {
        if (node == 0 || node > 7 || !(pending & (1u << node))) return false;
        if (now - sentAt[node] >= timeoutMs) {
            complete(node);
            ++expired;
            return false;
        }
        ++merged;
        return true;
    }
    void submitted(uint8_t node, uint32_t now) {
        if (node == 0 || node > 7) return;
        sentAt[node] = now;
        pending |= 1u << node;
    }
    void complete(uint8_t node) {
        if (node >= 1 && node <= 7) pending &= ~(1u << node);
    }
};
