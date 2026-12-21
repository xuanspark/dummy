#!/usr/bin/env python3
"""测试 CALIBRATION 命令并记录时序"""
import serial
import serial.tools.list_ports
import time
import sys

def find_ref_port():
    """查找 REF 板串口"""
    ports = list(serial.tools.list_ports.comports())
    for port in ports:
        print(f"发现串口: {port.device} - {port.description}")
        if "STM" in port.description or "USB" in port.description:
            return port.device
    return None

def main():
    port = find_ref_port()
    if not port:
        # 尝试常见的串口
        for test_port in ["COM3", "COM4", "COM5", "/dev/ttyUSB0", "/dev/ttyACM0"]:
            try:
                ser = serial.Serial(test_port, 115200, timeout=0.1)
                port = test_port
                print(f"使用串口: {port}")
                break
            except:
                continue

    if not port:
        print("错误: 未找到可用串口")
        return

    try:
        ser = serial.Serial(port, 115200, timeout=0.1)
        time.sleep(0.1)

        # 清空缓冲区
        ser.reset_input_buffer()
        ser.reset_output_buffer()

        print(f"\n连接到 {port}, 波特率 115200")
        print("=" * 60)

        # 先发送状态查询
        print("\n发送 #STATUS 查询当前状态...")
        ser.write(b"#STATUS\n")
        time.sleep(0.2)
        lines = []
        while ser.in_waiting:
            line = ser.readline().decode('utf-8', errors='ignore').strip()
            if line:
                lines.append(line)
                print(f"  {line}")

        # 发送 CALIBRATION 命令并记录时序
        print("\n" + "=" * 60)
        print("发送 !CALIBRATION 命令...")
        start_time = time.time()
        ser.write(b"!CALIBRATION\n")

        # 持续读取响应 2 秒
        lines = []
        while time.time() - start_time < 2.0:
            if ser.in_waiting:
                line = ser.readline().decode('utf-8', errors='ignore').strip()
                if line:
                    elapsed = (time.time() - start_time) * 1000  # 转换为毫秒
                    lines.append((elapsed, line))
                    print(f"[{elapsed:7.1f}ms] {line}")

                    # 检查是否包含 safety_latch
                    if "safety_latch" in line.lower():
                        print(f"\n!!! 检测到 safety_latch 错误在 {elapsed:.1f}ms !!!")
            else:
                time.sleep(0.01)

        print("\n" + "=" * 60)
        print(f"测试完成，总耗时: {(time.time() - start_time)*1000:.1f}ms")

        ser.close()

    except Exception as e:
        print(f"错误: {e}")
        import traceback
        traceback.print_exc()

if __name__ == "__main__":
    main()
