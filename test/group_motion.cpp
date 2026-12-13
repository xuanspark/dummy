#include "../dummy/dummy-ref-core-fw/Bsp/communication/motion_parser.hpp"
#include "../dummy/dummy-ref-core-fw/Robot/instances/group_action.hpp"
#include <cassert>
#include <cstdio>
#include <initializer_list>

int main()
{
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
