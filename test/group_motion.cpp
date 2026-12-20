#include "../dummy/dummy-ref-core-fw/Bsp/communication/motion_parser.hpp"
#include "../dummy/dummy-ref-core-fw/Bsp/communication/joint_hand.hpp"
#include "../dummy/dummy-ref-core-fw/Robot/instances/group_action.hpp"
#include "../dummy/dummy-ref-core-fw/Robot/instances/hand_position.hpp"
#include "../dummy/dummy-ref-core-fw/Robot/instances/pending_actions.hpp"
#include <cassert>
#include <cstdio>
#include <initializer_list>

int main()
{
    // HD_O 运行时 CLOSE 已入队，故障恢复不应使旧票据重新有效。
    PendingActions pending;
    const auto oldClose = pending.generation;
    pending.accepted(true);
    assert(pending.blocked(true, true));
    pending.fault();
    assert(pending.cancelled(oldClose));
    pending.complete(true);
    assert(!pending.blocked(true, true));
    const auto newClose = pending.generation;
    pending.accepted(true);
    assert(pending.cancelled(oldClose) && !pending.cancelled(newClose));
    assert(pending.blocked(true, true) && pending.blocked(true, false));
    pending.complete(true);
    assert(pending.blocked(false, true) && !pending.blocked(false, false));
    char field[16];
    JointHand::format(field, 1, -99.92f, 0, -200, true);
    assert(!std::strcmp(field, "H:1:49.96"));
    JointHand::format(field, 0, 99.92f, 0, 200, true);
    assert(!std::strcmp(field, "H:0:50.04"));
    for (int n = 0; n <= 100; ++n) {
        char expected[16];
        for (int action : {0, 1}) {
            const int opening = GroupAction::opening(action, n);
            JointHand::format(field, action, -1.9377f * opening, 0, -193.77f, true);
            std::snprintf(expected, sizeof(expected), "H:%d:%d.00", action, n);
            assert(!std::strcmp(field, expected));
        }
    }
    JointHand::format(field, 2, -80, 0, -200, true);
    assert(!std::strcmp(field, "H:2"));
    JointHand::format(field, 1, -80, 0, -200, false);
    assert(!std::strcmp(field, "HAND_VALID:0"));
    JointHand::format(field, 0, 0, 0, 0, true);
    assert(!std::strcmp(field, "HAND_VALID:0"));
    for (int state : {-1, 0, 1, 2, 3}) {
        assert(!JointHand::format(field, state, -80, 0, -200, false));
        assert(!std::strcmp(field, "HAND_VALID:0"));
        assert(!JointHand::format(field, state, NAN, 0, -200, true));
    }
    assert(!JointHand::format(field, -1, -80, 0, -200, true));
    // 复现从比例全关到 1% 的两种反馈，不能把 0.59% 当成已经到位。
    HandPosition::Confirmation confirmation;
    // 首次接触必须在标定端点附近，不能将途中卡阻直接重定义成端点。
    float offset = 0;
    assert(HandPosition::openOffset(180.06f, 45, false, offset) && offset == 180);
    assert(!HandPosition::openOffset(180.06f, 45, true, offset));
    assert(!HandPosition::openOffset(0.78f, 45, false, offset));
    assert(!HandPosition::openOffset(19.5f, 45, false, offset));
    assert(HandPosition::openOffset(-0.11f, 45, true, offset) && offset == 0);
    // 电流爬升完成不能替代接触，断帧或漂移需要重新累积。
    for (int n = 0; n < 6; ++n) {
        assert(!confirmation.updateOpenHold(0.74f, true, true));
        assert(!confirmation.updateOpenHold(0.01f, true, false));
    }
    assert(!confirmation.updateOpenHold(0.12f, true, true));
    assert(!confirmation.updateOpenHold(0.12f, false, true));
    for (float e : {0.78f, 0.76f, 0.79f, 0.78f, 0.77f})
        assert(!confirmation.updateOpenHold(e, true, true));
    assert(confirmation.updateOpenHold(0.78f, true, true));
    assert(!confirmation.updateOpenHold(1.01f, true, true));
    for (float e : {0.1f, 0.2f, 0.3f, 0.4f, 0.5f, 0.6f, 0.7f, 0.8f})
        assert(!confirmation.updateOpenHold(e, true, true));
    assert(!confirmation.updateOpenHold(NAN, true, true));
    assert(!confirmation.updateOpenHold(-0.21f, true, true));
    for (float actual : {0.58f, 0.59f, 0.59f})
        assert(!confirmation.update(1, (actual - 1) * 1.9377f, true));
    assert(!confirmation.update(1, 0.13f, true));
    assert(!confirmation.update(1, 0.12f, true));
    assert(!confirmation.update(1, 0.12f, false));
    assert(!confirmation.update(1, 0.13f, true));
    assert(!confirmation.update(1, 0.14f, true));
    assert(confirmation.update(1, 0.12f, true));
    assert(!confirmation.update(1, -0.21f, true));
    assert(!confirmation.update(1, 0.11f, true));
    assert(!HandPosition::within(0, -0.99f));
    assert(!HandPosition::within(100, 0.99f));
    assert(HandPosition::within(0, -0.19f));
    assert(HandPosition::within(100, 0.19f));
    assert(!HandPosition::within(100, 0.83f));
    assert(GroupAction::feedback(-0.01f, 0, -193.77f, true, true) == 0);
    assert(GroupAction::feedback(-96.81f, 0, -193.77f, true, true) == 2);
    assert(GroupAction::feedback(-96.81f, 0, -193.77f, true, false) == -1);
    assert(!HandPosition::within(100, 1.01f));
    assert(!HandPosition::within(99, -0.99f));
    assert(HandPosition::withinEndpoint(0, -0.99f));
    assert(HandPosition::withinEndpoint(100, 0.99f));
    assert(!HandPosition::withinEndpoint(0, -1.01f));
    float joints[6]{}, speed = 10;
    int hand = 0;
    for (auto cmd : {"&0,0,90,0,0,0,2", "@0,0,90,0,0,0,2", ">0,0,90,0,0,0,2"}) {
        assert(MotionParser::Parse(cmd, joints, speed, &hand));
        assert(hand == -1 && speed == 2 && joints[2] == 90);
    }
    for (auto cmd : {"&0,0,90,0,0,0,1,0", "&0,0,90,0,0,0,2,101",
                     "&0,0,90,0,0,0,,10", "&0,0,90,0,0,0,1,10,1",
                     ">0,0,90,0,0,0,1,10",
                     "&nan,0,90,0,0,0,0,10", "&0,0,90,0,0,0,1,inf"})
        assert(!MotionParser::Parse(cmd, joints, speed, &hand));
    assert(!MotionParser::Parse("&0,0,90,0,0,0,1,10", joints, speed));
    int amount = -1;
    for (auto cmd : {"&0,0,90,0,0,0,2:1,10", "&0,0,90,0,0,0,1:101,10",
                     "&0,0,90,0,0,0,0:-1,10", "&0,0,90,0,0,0,0:,10",
                     "&0,0,90,0,0,0,0:2.2,10", "&0,0,90,0,0,0,3,10"})
        assert(!MotionParser::Parse(cmd, joints, speed, &hand, &amount));
    for (int code : {0, 1, 2, 1, 0}) {
        char row[48];
        std::snprintf(row, sizeof(row), "&0,0,90,0,0,0,%d,10", code);
        assert(MotionParser::Parse(row, joints, speed, &hand, &amount));
        assert(hand == code && amount == -1 && speed == 10);
    }
    for (int code : {0, 1, 2}) {
        char row[48];
        std::snprintf(row, sizeof(row), "@0,0,90,0,0,0,%d,10", code);
        assert(MotionParser::Parse(row, joints, speed, &hand, &amount));
        assert(hand == code && amount == -1 && speed == 10);
    }
    assert(MotionParser::Parse("@0,0,90,0,0,0,1:50,10", joints, speed, &hand, &amount));
    assert(hand == 1 && amount == 50 && speed == 10);
    assert(GroupAction::matches(2, 0) && GroupAction::matches(2, 2));
    assert(!GroupAction::matches(0, 2) && !GroupAction::matches(2, 1));
    assert(GroupAction::feedback(-70, 20, -174, true, true) == 2);
    assert(GroupAction::feedback(-70, 20, -174, false, true) == -1);
    for (int n = 0; n <= 100; ++n) {
        float percent = -1;
        char text[8];
        std::snprintf(text, sizeof(text), "%d", n);
        assert(MotionParser::ParsePercent(text, percent) && percent == n);
        for (int code : {0, 1}) {
            char row[48];
            std::snprintf(row, sizeof(row), "&0,0,90,0,0,0,%d:%d,10", code, n);
            assert(MotionParser::Parse(row, joints, speed, &hand, &amount));
            assert(GroupAction::opening(hand, amount) == (code ? n : 100 - n));
        }
    }
}
