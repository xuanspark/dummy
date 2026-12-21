set pagination off
set confirm off
target extended-remote localhost:3333
monitor reset halt
load dummy/dummy-ref-core-fw/build/dummy-ref-core-fw.elf
monitor reset init
monitor resume
quit
