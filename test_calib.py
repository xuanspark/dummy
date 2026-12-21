#!/usr/bin/env python3
"""测试 CALIBRATION 命令时序"""
import sys
import time
sys.path.insert(0, r'D:\Desktop\t3\shared\device')

from robot_link.transport import SerialLink
import serial.tools.list_ports

def main():
    port = "COM3"
    print(f"使用串口: {port}")

    # 创建连接
    import tempfile
    temp_dir = tempfile.mkdtemp(prefix="t3_test_")
    print(f"临时目录: {temp_dir}")

    print("正在连接串口...")
    link = SerialLink(port, 115200, temp_dir)
    print("串口已连接")
    time.sleep(1)

    print("\n发送 #STATUS 查询...")
    try:
        result = link.request("#STATUS", timeout=3)
        print("响应:")
        for line in result['lines']:
            if line.strip():
                print(f"  {line}")
    except Exception as e:
        print(f"#STATUS 失败: {e}")
        link.close()
        return

    print("\n" + "="*70)
    print("发送 !CALIBRATION 命令...")
    print("="*70)

    start = time.time()
    try:
        result = link.request("!CALIBRATION", timeout=10)
        duration = result['elapsed_ms']

        print(f"\n响应 (耗时 {duration}ms):")
        for line in result['lines']:
            if line.strip():
                print(f"  {line}")
                if "safety_latch" in line.lower():
                    print(f"\n>>> 发现 safety_latch 错误! <<<")

        print(f"\n总耗时: {duration}ms")
    except Exception as e:
        duration = (time.time() - start) * 1000
        print(f"\n命令失败 (耗时 {duration:.1f}ms): {e}")

    link.close()

if __name__ == "__main__":
    main()
