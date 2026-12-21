set pagination off
set confirm off
file dummy/dummy-ref-core-fw/build/Core-STM32F4-fw.elf
target extended-remote localhost:3333

# 暂停程序读取状态
monitor halt

# dummy 对象地址
set $dummy = (void*)0x2001a3c8

# 读取 dummy 对象前 200 个字（800 字节），找 motorJ 指针数组
x/200xw $dummy

# 继续运行
c &

quit
