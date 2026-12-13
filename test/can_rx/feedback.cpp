// 编译时仅给本测试添加 -Itest/can_rx。
#include "../../dummy/dummy-ref-core-fw/UserApp/protocols/can_protocol.cpp"
#include <cstdio>
DummyRobot dummy;

int main()
{
    Bus bus;
    CAN_context ctx{&bus, {}};
    auto receive = [&](unsigned node, float angle, unsigned length = 8) {
        CAN_RxHeaderTypeDef header{(node << 7) | 0x23, 0, 0, 0, length, 0};
        uint8_t bytes[8] = {0,0,0,0,1,1,0,0};
        memcpy(bytes, &angle, 4);
        OnCanMessage(&ctx, &header, bytes);
    };
    // 不调用上位机查询，仅靠子板回包从 REST 更新到 HOME。
    receive(2, 75);
    receive(3, -90);
    printf("J2=%.1f J3=%.1f updates=%d\n", dummy.current[2]-75, dummy.current[3]+180, dummy.updates);
    if (dummy.current[2] != 75 || dummy.current[3] != -90) return 1;
    for (unsigned n=1; n<=6; ++n) {
        ctx.angles.submitted(n, 1);
        receive(n, 99, 3);
        if (!ctx.angles.join(n, 2) || dummy.current[n] == 99) return 2;
        receive(n, n);
        if (ctx.angles.join(n, 3) || dummy.current[n] != n || dummy.motorJ[n]->stalled) return 3;
    }
    receive(7, -193);
    if (!dummy.hand2->stalled || dummy.updates != 8 || dummy.canDroppedFrames != 6) return 4;
}
