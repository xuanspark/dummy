#include "../dummy/dummy-ref-core-fw/Robot/instances/teach_commands.hpp"
#include <cassert>
#include <initializer_list>

// 主机侧验证命令准入；不依赖串口和电机。
int main()
{
    using TeachCommands::allowed;
    for (auto command : {"!TEACH_DRAG", "!TEACH_EDIT", "!TEACH_OFF"}) {
        assert(allowed(command, false, false, false, false));
        assert(allowed(command, true, true, true, false));
    }
    for (auto command : {"&1,0,90,0,0,0,5", "!HD_O", "!HD_C", "!HD_POS 0"}) {
        assert(allowed(command, true, true, true, false));
        assert(!allowed(command, false, true, true, false));
        assert(!allowed(command, true, false, true, false));
        assert(!allowed(command, true, true, false, false));
        assert(!allowed(command, true, true, true, true));
    }
    for (auto command : {"!TEACH_ON", "!TEACH_OFF extra", "!HOME", "!START", "!CLOSE", "!RESET",
                         "!CALIBRATION", "!HD_ZERO", "!HD_DIS", "!HD_EN", "!HD_OOPS", "!HD_POSX 7",
                         "@1,0,90,0,0,0", ">1,0,90,0,0,0", "!HD_POS ", "&", "", "#CMDMODE 4"}) {
        assert(!allowed(command, true, true, true, false));
        assert(!allowed(command, false, false, false, false));
    }
}
