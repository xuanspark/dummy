# 35motor12050001的J7只读采样；不暂停、不复位、不写RAM或Flash。
# 地址与原v3采样一致；Python端还会核验控制器对象指针。
init
if {![info exists WATCH_MS]} { set WATCH_MS 1200000 }
set t0 [clock milliseconds]
while {[expr {[clock milliseconds] - $t0}] < $WATCH_MS} {
    set t [expr {[clock milliseconds] - $t0}]
    if {[catch {
        set tick [read_memory 0x20000e18 32 1]
        set wd [read_memory 0x20001804 32 2]
        set err [read_memory 0x20000b08 32 6]
        set esr [read_memory 0x40006418 32 1]
        set adc [read_memory 0x20000a98 16 2]
        set ctrl [read_memory 0x20001768 32 26]
        echo "T $t TICK $tick WD $wd ERR $err ESR $esr ADC $adc CTRL $ctrl"
    } msg]} { echo "ERR $t $msg" }
    sleep 25
}
shutdown
