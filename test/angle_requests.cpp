#include "../dummy/dummy-ref-core-fw/Bsp/communication/angle_requests.hpp"
#include <cassert>

int main()
{
    AngleRequests requests;
    // 模拟轮询和主机同时请求七个节点，回包按逆序抵达。
    for (uint32_t cycle = 0; cycle < 1000; ++cycle) {
        const auto now = 20 * cycle;
        for (int n = 1; n <= 7; ++n) {
            assert(!requests.join(n, now));
            requests.submitted(n, now);
        }
        for (int n = 7; n >= 1; --n) {
            assert(requests.join(n, now));
            requests.complete(n);
            assert(!requests.join(n, now));
        }
    }
    assert(requests.merged == 7000 && requests.expired == 0);
    // 丢包后跨越毫秒计数回绕，重复查询不得延长首个请求的有效期。
    requests.submitted(7, UINT32_MAX - 4);
    assert(requests.join(7, 4));
    assert(!requests.join(7, 5));
    assert(requests.expired == 1);
    // 邮箱提交失败时不登记，下一次仍可重新申请。
    assert(!requests.join(7, 6));
    requests.submitted(7, 6);
    requests.complete(1);
    assert(requests.join(7, 7));
    requests.complete(7);
    assert(!requests.join(7, 8));
}
