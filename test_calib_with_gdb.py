#!/usr/bin/env python3
"""发送 CALIBRATION 后触发 GDB 读取"""
import serial
import time
import subprocess

def main():
    port = "COM3"
    ser = serial.Serial(port, 115200, timeout=0.1)

    print("发送 !CALIBRATION 命令...")
    start_time = time.time()
    ser.write(b"!CALIBRATION\n")

    # 读取响应
    while time.time() - start_time < 1.5:
        if ser.in_waiting:
            line = ser.readline().decode('utf-8', errors='ignore').strip()
            if line:
                elapsed = (time.time() - start_time) * 1000
                print(f"[{elapsed:7.1f}ms] {line}")

                if "safety_latch" in line.lower():
                    print(f"\n!!! 检测到错误,立即读取 GDB 状态 !!!\n")
                    ser.close()

                    # 执行 GDB 脚本
                    subprocess.run([
                        r"E:\Gcc\bin\arm-none-eabi-gdb.exe",
                        "--batch",
                        "-x", "stlink_check.gdb"
                    ])
                    return
        else:
            time.sleep(0.01)

    ser.close()

if __name__ == "__main__":
    main()
