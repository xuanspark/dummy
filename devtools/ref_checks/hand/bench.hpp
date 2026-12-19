#pragma once

#include "communication.hpp"
#include "ctrl_step.hpp"
#include "hand_release.hpp"
#include "motion_parser.hpp"
#include "pending_actions.hpp"
#include "rgb_memory.hpp"
#include <cstdio>
#include <string>

#ifdef NDEBUG
#error "请启用断言运行 J7 回归"
#endif

// 仅补齐主机上没有的六轴、队列及灯效类型；手爪和机器人类定义来自生产头文件。
struct DOF6Kinematic {
    struct Joint6D_t { float a[6]; };
    struct Pose6D_t {};
};
constexpr int ALL = 0;
namespace RGB { enum { AUTO_WORKING, AUTO_STANDBY, AUTO_TEACHING }; }
using osMessageQueueId_t = void*;
inline void* osMessageQueueNew(...) { return nullptr; }
inline int make_protocol_object(...) { return 0; }
inline void osDelay(uint32_t ms) { assert(!irqMask); nowMs += ms; }
inline void HAL_Delay(uint32_t ms) { osDelay(ms); }
class DummyRobot;
extern DummyRobot dummy;
