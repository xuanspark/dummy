#include <cstring>
#include <cstdio>
#include <cassert>
#include <deque>
#include <string>
#include "pending_actions.hpp"
#include "motion_parser.hpp"
#include "teach_commands.hpp"
int __get_PRIMASK(){return 0;}
void __disable_irq(){}
void __set_PRIMASK(int){}
void osDelay(int){assert(false);}
enum {STATE_NORMAL,STATE_EMERGENCY_STOP,COMMAND_TARGET_POINT_INTERRUPTABLE=3,osOK=0};
int Output(int c){return c;}
struct TransactionSink{int c;unsigned id;};
unsigned reply;char msg[120];
struct Sink{int c;unsigned id;Sink(int x,unsigned y):c(x),id(y){}};
#define TransactionSink Sink
template<typename... A>void Respond(Sink s,const char* fmt,A...args){reply=s.id;snprintf(msg,120,fmt,args...);}
struct CommandMessage{char text[128];uint8_t channel;uint32_t request,faultEpoch;};
std::deque<CommandMessage> q;
int osMessageQueuePut(int,CommandMessage*m,int,int){q.push_back(*m);return 0;}
int osMessageQueueGet(int,CommandMessage*m,void*,unsigned){if(q.empty()) return 1; *m=q.front();q.pop_front();return 0;}
struct DummyRobot{
 int robotState=0,commandMode=0;
 unsigned scheduledActions=0,stopEpoch=0,editEpoch=0;
 bool pauseRequested=false,taskActive=false,armMotionActive=false,maintenanceActive=false,groupActive=false;
 PendingActions pendingActions;
 bool AllowsTeachCommand(const char*){return false;}
 bool IsEnabled(){return true;}
 bool IsTeaching(){return false;}
 float GetJointSpeed(){return 10;}
 template<typename... A>bool MoveJ(A...){return false;}
 struct CommandHandler{
 DummyRobot* context;
 int commandFifo=0;
 unsigned activeRequest=0,activeChannel=0,activeFaultEpoch=0,teachEpoch=0;
 bool teachPending=false;
 unsigned GetSpace(){return 16-q.size();}
 unsigned Push(const char*,uint8_t,uint32_t);
 bool Pop(char*,size_t,unsigned);
 unsigned ParseCommand(const char*);
 };
};
uint32_t DummyRobot::CommandHandler::Push(const char* command, uint8_t channel, uint32_t request)
{
    if (!command) return 0xfb;
    const bool switching = TeachCommands::isSwitch(command);
    if (context->robotState == STATE_NORMAL && !strcmp(command, "!TEACH_OFF")) return 0xfe;
    if ((context->robotState != STATE_NORMAL &&
         !context->AllowsTeachCommand(command)) || context->pauseRequested) return 0xfe;
    const bool handZero = strcmp(command, "!HD_ZERO") == 0;
    if (strcmp(command, "!START") != 0 && !context->IsTeaching() && !handZero && !context->IsEnabled()) return 0xfd;
    const size_t length = strnlen(command, sizeof(CommandMessage::text));
    if (length == 0 || length >= sizeof(CommandMessage::text)) return 0xfb;
    CommandMessage message{};
    std::memcpy(message.text, command, length);
    message.channel = channel;
    message.request = request;
    // 浮点解析放在临界区外，避免阻塞 USB、CAN 与急停中断。
    float values[6] = {};
    float speed = context->GetJointSpeed();
    int action = -1, amount = -1;
    const bool hasJointTarget = command[0] == '&' && MotionParser::Parse(command, values, speed, &action, &amount);
    if (command[0] == '&' && !hasJointTarget) return 0xfb;
    uint32_t mask = __get_PRIMASK();
    __disable_irq();
    const bool exclusive = switching || context->IsTeaching() || action >= 0;
    const bool close = !strcmp(command, "!CLOSE");
    if (context->pendingActions.blocked(context->IsEnabled(), close)) {
        __set_PRIMASK(mask);
        return 0xfc;
    }
    if (teachPending || (exclusive && (context->scheduledActions || context->taskActive || context->armMotionActive))) {
        __set_PRIMASK(mask);
        return 0xfc;
    }
    if (context->maintenanceActive ||
        (context->robotState != STATE_NORMAL &&
         !context->AllowsTeachCommand(command)) || context->pauseRequested) {
        bool busy = context->maintenanceActive;
        __set_PRIMASK(mask);
        return busy ? 0xfc : 0xfe;
    }
    // 模式 2 在当前动作执行期间直接替换目标，不再把过期目标排到队尾。
    if (context->commandMode == COMMAND_TARGET_POINT_INTERRUPTABLE && context->taskActive &&
        hasJointTarget && context->MoveJ(values[0], values[1], values[2], values[3], values[4], values[5])) {
        __set_PRIMASK(mask);
        return 0xfa;
    }
    message.faultEpoch = context->pendingActions.generation;
    ++context->scheduledActions;
    auto status = osMessageQueuePut(commandFifo, &message, 0, 0);
    if (status == osOK) context->pendingActions.accepted(close);
    if (status != osOK) --context->scheduledActions;
    else if (exclusive) {
        teachPending = true;
        teachEpoch = context->stopEpoch;
    }
    __set_PRIMASK(mask);
    if (status != osOK) return 0xff;
    return GetSpace();
}
bool DummyRobot::CommandHandler::Pop(char* buffer, size_t capacity, uint32_t timeout)
{
    if (!buffer || capacity == 0) return false;
    CommandMessage message{};
    if (osMessageQueueGet(commandFifo, &message, nullptr, timeout) != osOK) return false;
    activeChannel = message.channel;
    activeRequest = message.request;
    activeFaultEpoch = message.faultEpoch;
    message.text[sizeof(message.text) - 1] = 0;
    strncpy(buffer, message.text, capacity - 1);
    buffer[capacity - 1] = 0;
    return true;
}
uint32_t DummyRobot::CommandHandler::ParseCommand(const char* command)
{
    if (!command || !command[0]) return GetSpace();
    float values[6] = {}, speed = context->GetJointSpeed();
    int action = -1, amount = -1;
    const bool valid = MotionParser::Parse(command, values, speed, &action, &amount);
    for (;;) {
        uint32_t mask = __get_PRIMASK();
        __disable_irq();
        // 已出队但尚未执行的命令同样作废；即使已经恢复也不能重放故障前的任务。
        if (context->pendingActions.cancelled(activeFaultEpoch)) {
            context->pendingActions.complete(!strcmp(command, "!CLOSE"));
            teachPending = false;
            --context->scheduledActions;
            __set_PRIMASK(mask);
            TransactionSink output(Output(activeChannel), activeRequest);
            Respond(output, "%s Error: cancelled_after_fault", !strcmp(command, "!CLOSE") ? "Close" : "Task");
            return GetSpace();
        }
        // 急停使此前的扶稳确认失效，恢复后不能延迟执行失能。
        if (teachPending && (teachEpoch != context->stopEpoch ||
            (context->IsTeaching() && !context->AllowsTeachCommand(command)))) {
            teachPending = false;
            --context->scheduledActions;
            __set_PRIMASK(mask);
            TransactionSink output(Output(activeChannel), activeRequest);
            Respond(output, "Teach Error: interrupted");
            return GetSpace();
        }
        bool ready = context->robotState == STATE_NORMAL || context->AllowsTeachCommand(command);
        if (ready && teachPending) context->editEpoch = teachEpoch;
        if (ready) {
            context->groupActive = valid && action >= 0;
            context->taskActive = true;
        }
        __set_PRIMASK(mask);
        if (ready) break;
        osDelay(5);
    }
 return 999;
}
int main(){
for(int popped=0;popped<2;++popped)for(int resume=0;resume<2;++resume){
 DummyRobot d;
 DummyRobot::CommandHandler h{&d};
 char buf[128];
 d.taskActive=true;
 assert(h.Push("!CLOSE",1,42)==15);
 assert(h.Push("!CLOSE",1,43)==0xfc);
 if(popped)assert(h.Pop(buf,128,0));
 d.pendingActions.fault();
 d.robotState=STATE_EMERGENCY_STOP;
 d.taskActive=false;
 if(!popped)assert(h.Pop(buf,128,0));
 if(resume)d.robotState=STATE_NORMAL;
 reply=0;
 assert(h.ParseCommand(buf)==16);
 assert(reply==42 && !strcmp(msg,"Close Error: cancelled_after_fault"));
 assert(!d.taskActive && !d.scheduledActions && !d.pendingActions.closing);
 d.robotState=STATE_NORMAL;
 assert(h.Push("!CLOSE",1,44)==15);
 assert(h.Pop(buf,128,0));
 assert(h.ParseCommand(buf)==999 && d.taskActive);
 printf("popped=%d resume=%d old=cancelled new=ready\n",popped,resume);
}
}

