"""构建后检查实际侧车EXE，仅使用显式软件模拟及独立目录。"""

import argparse
import json
from pathlib import Path
import subprocess
import time
from urllib.request import ProxyHandler, Request, build_opener


def verify(executable, folder):
    folder.mkdir(parents=True, exist_ok=False)
    ready = folder / "ready.json"
    command = [str(executable.resolve()), "--simulation", "--data-dir", str(folder.resolve()),
               "--ready-file", str(ready.resolve())]
    process = subprocess.Popen(command, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                               stderr=subprocess.DEVNULL, creationflags=subprocess.CREATE_NO_WINDOW)
    opener = build_opener(ProxyHandler({}))
    session = None
    try:
        deadline = time.monotonic() + 90
        while time.monotonic() < deadline:
            if process.poll() is not None:
                raise RuntimeError("侧车EXE提前退出，请查看本次独立目录日志")
            try:
                value = json.loads(ready.read_text(encoding="utf-8"))
                request = Request(value["url"] + "/__desktop/health", headers={"x-desktop-token": value["token"]})
                with opener.open(request, timeout=2) as response:
                    if json.load(response)["application"] != "t3-sidecar":
                        raise RuntimeError("侧车身份校验失败")
                session = value
                break
            except (OSError, ValueError):
                time.sleep(0.25)
        if not session:
            raise TimeoutError("侧车EXE未在90秒内就绪")
        with opener.open(session["url"] + "/", timeout=5) as response:
            if b"<html" not in response.read():
                raise RuntimeError("侧车缺少打包后的Vue页面")
        with opener.open(session["url"] + "/api/status", timeout=5) as response:
            if json.load(response).get("simulation") is not True:
                raise RuntimeError("封装验证必须为显式软件模拟")
        from websockets.sync.client import connect

        with connect(session["url"].replace("http:", "ws:") + "/ws/status", proxy=None) as stream:
            if json.loads(stream.recv(timeout=5))["robot"]["simulation"] is not True:
                raise RuntimeError("侧车WebSocket反馈不正确")
        request = Request(session["url"] + "/__desktop/shutdown", data=b"", method="POST",
                          headers={"x-desktop-token": session["token"]})
        with opener.open(request, timeout=5) as response:
            if not json.load(response).get("accepted"):
                raise RuntimeError("侧车拒绝退出")
        if process.wait(timeout=15) != 0:
            raise RuntimeError("侧车退出码异常")
        (folder / "smoke.json").write_text(json.dumps({"passed": True, "mode": "local_simulation",
                                                       "checks": ["health", "static", "status", "websocket", "shutdown"]}, indent=2), encoding="utf-8")
    finally:
        if process.poll() is None:
            # 此进程由本函数强制使用模拟模式创建，不持有机械臂控制权。
            process.terminate()
            process.wait(timeout=10)


def main():
    parser = argparse.ArgumentParser(description="已封装侧车的软件模拟冒烟测试")
    parser.add_argument("--exe", required=True, type=Path)
    parser.add_argument("--folder", required=True, type=Path)
    args = parser.parse_args()
    verify(args.exe, args.folder)


if __name__ == "__main__":
    main()
