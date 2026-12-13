#include "../dummy/dummy-ref-core-fw/Bsp/communication/motion_parser.hpp"
#include "../dummy/dummy-ref-core-fw/Bsp/communication/joint_hand.hpp"
#include "../dummy/dummy-ref-core-fw/Robot/instances/group_action.hpp"
#include "../dummy/dummy-ref-core-fw/Robot/instances/hand_position.hpp"
#include <cassert>
#include <cstdio>
#include <initializer_list>

int main()
{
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
    // 电流爬升完成不能替代接触；复现旧版 0.74° 回弹并验证断帧重计。
    for (int n = 0; n < 6; ++n) {
        assert(!confirmation.updateOpenHold(0.74f, true, true));
        assert(!confirmation.updateOpenHold(0.01f, true, false));
    }
    assert(!confirmation.updateOpenHold(0.12f, true, true));
    assert(!confirmation.updateOpenHold(0.12f, false, true));
    assert(!confirmation.updateOpenHold(0.12f, true, true));
    assert(!confirmation.updateOpenHold(0.12f, true, true));
    assert(confirmation.updateOpenHold(0.12f, true, true));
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
    float joints[6]{}, speed = 10;
    int hand = 0;
    for (auto cmd : {"&0,0,90,0,0,0,2", "@0,0,90,0,0,0,2", ">0,0,90,0,0,0,2"}) {
        assert(MotionParser::Parse(cmd, joints, speed, &hand));
        assert(hand == -1 && speed == 2 && joints[2] == 90);
    }
    for (auto cmd : {"&0,0,90,0,0,0,1,0", "&0,0,90,0,0,0,2,101",
                     "&0,0,90,0,0,0,,10", "&0,0,90,0,0,0,1,10,1",
                     "@0,0,90,0,0,0,1,10", ">0,0,90,0,0,0,1,10",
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
