35hand 目录是 35 子板固件的兼容构建入口，实际源码统一维护在 `../dummy-35motor-fw/`。

请优先修改和构建 `dummy-35motor-fw`。从本目录执行 CMake 时，会复用 35motor 的源码、链接脚本和输出目标，适用于原来按 35hand 路径调用的脚本。

使用 STM32CubeMX 重新生成 35motor 工程后，需要重新检查 `stm32f1xx_it.c` 的改动。
