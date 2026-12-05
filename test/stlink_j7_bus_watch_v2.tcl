# 不停机只读采样 J7（35motor12050001，错误被动不再复位外设）。
# 字段：uwTick、看门狗锁存字节、最近有效帧时刻、离线起始时刻/错误计数/最近错误/最近重建时刻/重建次数/重建标志、
#       ESR(TEC/REC/LEC)、ADC(电源电压原始值、驱动温度原始值)
init
if {![info exists WATCH_MS]} { set WATCH_MS 20000 }
set t0 [clock milliseconds]
while {[expr {[clock milliseconds] - $t0}] < $WATCH_MS} {
    set t [expr {[clock milliseconds] - $t0}]
    if {[catch {
        set tick [read_memory 0x20000e18 32 1]
        set wd [read_memory 0x20001804 32 2]
        set err [read_memory 0x20000b08 32 6]
        set esr [read_memory 0x40006418 32 1]
        set adc [read_memory 0x20000a98 16 2]
        echo "T $t TICK $tick WD $wd ERR $err ESR $esr ADC $adc"
    } msg]} { echo "ERR $t $msg" }
}
shutdown
