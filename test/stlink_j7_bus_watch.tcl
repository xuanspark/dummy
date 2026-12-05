# 不停机只读采样 J7（35motor11230010）：在原有字段基础上增加 CAN 收发错误计数、邮箱状态和时钟配置。
# 字段：uwTick、看门狗、CAN 错误计数/最近错误/恢复时刻/恢复标志、MSR、TSR、ESR(TEC/REC/LEC)、RCC_CR、RCC_CFGR、ADC(电源电压原始值、驱动温度原始值)
init
if {![info exists WATCH_MS]} { set WATCH_MS 20000 }
set t0 [clock milliseconds]
while {[expr {[clock milliseconds] - $t0}] < $WATCH_MS} {
    set t [expr {[clock milliseconds] - $t0}]
    if {[catch {
        set tick [read_memory 0x20000e10 32 1]
        set wd [read_memory 0x200017fc 32 2]
        set err [read_memory 0x20000b08 32 4]
        set msr [read_memory 0x40006404 32 2]
        set esr [read_memory 0x40006418 32 1]
        set rcc [read_memory 0x40021000 32 2]
        set adc [read_memory 0x20000a98 16 2]
        echo "T $t TICK $tick WD $wd ERR $err MSR_TSR $msr ESR $esr RCC $rcc ADC $adc"
    } msg]} { echo "ERR $t $msg" }
}
shutdown
