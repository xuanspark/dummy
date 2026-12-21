set pagination off
set confirm off
file dummy/dummy-ref-core-fw/build/Core-STM32F4-fw.elf
target extended-remote localhost:3333

# ????????
monitor halt

# motorJ[1] ?? (? dummy+276 ???)
set $motor1 = (void*)0x2001b3d0

# ?? motorJ[1] ???? 100 ?? (400 ??)
printf "\n=== motorJ[1] @ 0x2001b3d0 ===\n"
x/100xw $motor1

# ????
c &

quit
