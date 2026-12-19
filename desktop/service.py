"""识别与复用Vite开发服务；仅清理由本次桌面进程创建的前端。"""

from dataclasses import dataclass
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import time
from urllib.parse import urlsplit
from urllib.request import ProxyHandler, build_opener


ROOT = Path(__file__).resolve().parents[1]
PYTHON_ROOT = ROOT / "上位机开发" / "python"
EDITIONS = {
    "local": {"folder": "普通版", "port": 5177, "backend": "http://127.0.0.1:8136", "name": "普通版"},
    "ros2": {"folder": "ros版", "port": 5176, "backend": "http://127.0.0.1:8016", "name": "ROS 2版"},
}
ROS_SCRIPTS = PYTHON_ROOT / EDITIONS["ros2"]["folder"] / "scripts"


def backend_origin(value):
    parsed = urlsplit(value)
    if (parsed.scheme not in {"http", "https"} or not parsed.hostname or
            parsed.username or parsed.password or parsed.query or parsed.fragment or
            parsed.path not in {"", "/"}):
        raise ValueError("后端地址必须是HTTP或HTTPS服务地址，不含账号、路径或查询参数")
    try:
        parsed.port
    except ValueError as error:
        raise ValueError("后端端口不合法") from error
    return value.rstrip("/")


@dataclass(frozen=True)
class DesktopConfig:
    edition: str = "local"
    port: int | None = None
    backend: str | None = None

    def __post_init__(self):
        if self.edition not in EDITIONS:
            raise ValueError("请选择普通版local或ROS版ros2")
        if self.port is not None and not 1024 <= self.port <= 65535:
            raise ValueError("前端端口必须在1024至65535之间")
        if self.backend:
            object.__setattr__(self, "backend", backend_origin(self.backend))

    @property
    def project(self):
        return PYTHON_ROOT / EDITIONS[self.edition]["folder"]

    @property
    def frontend(self):
        return self.project / "前端"

    @property
    def backend_path(self):
        return self.project / "后端"

    @property
    def url(self):
        return f"http://127.0.0.1:{self.port or EDITIONS[self.edition]['port']}"

    @property
    def default_backend(self):
        return self.backend or EDITIONS[self.edition]["backend"]


def read_json(url, timeout=2):
    # 本机开发服务不经系统代理，避免受到代理规则影响。
    with build_opener(ProxyHandler({})).open(url, timeout=timeout) as response:
        return json.loads(response.read(1048576).decode("utf-8"))


class FrontendService:
    def __init__(self, config, folder, emit=lambda *args, **kwargs: None):
        self.config = config
        self.folder = Path(folder)
        self.emit = emit
        self.process = None
        self.metadata = None
        self.reused = False

    def validate(self, metadata):
        if not isinstance(metadata, dict) or (
            metadata.get("application") != "t3-workbench" or
            metadata.get("edition") != self.config.edition or
            metadata.get("mode") != "development" or not metadata.get("hmr")
        ):
            raise RuntimeError("前端端口被其他服务占用，不能作为本版桌面开发页面复用")
        backend = backend_origin(metadata.get("backend", ""))
        if self.config.backend and backend != self.config.backend:
            raise RuntimeError("现有前端代理的后端地址与指定值不同，请使用其他前端端口或调整原开发服务")
        return metadata

    def ensure(self):
        port = self.config.port or EDITIONS[self.config.edition]["port"]
        try:
            with socket.create_connection(("127.0.0.1", port), timeout=1):
                occupied = True
        except OSError:
            occupied = False
        if occupied:
            try:
                self.metadata = self.validate(read_json(self.config.url + "/__t3_desktop"))
            except Exception as error:
                raise RuntimeError(f"不能复用{self.config.url}：{error}") from error
            self.reused = True
            self.emit("frontend_reused", url=self.config.url, metadata=self.metadata)
            return self.metadata

        node = os.environ.get("T3_NODE_BINARY") or shutil.which("node.exe") or shutil.which("node")
        if not node:
            raise RuntimeError("未找到Node.js，请配置PATH或T3_NODE_BINARY")
        if not (self.config.frontend / "node_modules/vite").is_dir():
            raise RuntimeError(f"前端依赖未安装，请先在{self.config.frontend}执行npm.cmd ci")
        self.folder.mkdir(parents=True, exist_ok=True)
        environment = os.environ.copy()
        environment["NODE_OPTIONS"] = "--max-old-space-size=128"
        command = [node, str(ROOT / "desktop/vite-dev.mjs"), str(self.config.frontend),
                   str(port), self.config.default_backend]
        flags = subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0
        with (self.folder / "vite.stdout.log").open("ab") as output, (self.folder / "vite.stderr.log").open("ab") as errors:
            self.process = subprocess.Popen(
                command, cwd=self.config.frontend, env=environment,
                stdin=subprocess.PIPE, stdout=output, stderr=errors, creationflags=flags,
            )
        self.emit("frontend_started", pid=self.process.pid, url=self.config.url)
        deadline = time.monotonic() + 45
        last_error = None
        while time.monotonic() < deadline:
            if self.process.poll() is not None:
                raise RuntimeError(f"前端启动失败，退出码{self.process.returncode}；请查看vite.stderr.log")
            try:
                self.metadata = self.validate(read_json(self.config.url + "/__t3_desktop", timeout=1))
                return self.metadata
            except Exception as error:
                last_error = error
                time.sleep(0.25)
        raise TimeoutError(f"等待前端开发服务超时：{last_error}")

    def close(self):
        # 不按端口或名称结束进程，绝不停止复用服务及后端。
        if self.process is not None and self.process.poll() is None:
            if self.process.stdin is not None:
                try:
                    self.process.stdin.write(b"shutdown\n")
                    self.process.stdin.flush()
                    self.process.wait(timeout=45)
                    self.process.stdin.close()
                    self.emit("owned_frontend_stopped", pid=self.process.pid, graceful=True)
                    return
                except (OSError, ValueError, subprocess.TimeoutExpired):
                    self.emit("frontend_shutdown_timeout", pid=self.process.pid)
            self.process.terminate()
            try:
                self.process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                self.process.kill()
                self.process.wait(timeout=5)
            self.emit("owned_frontend_stopped", pid=self.process.pid)


class InstanceLock:
    def __init__(self, path):
        self.path = Path(path)
        self.stream = None

    def acquire(self):
        import msvcrt

        self.path.parent.mkdir(parents=True, exist_ok=True)
        stream = self.path.open("a+b")
        try:
            stream.seek(0, 2)
            if stream.tell() == 0:
                stream.write(b"0")
                stream.flush()
            stream.seek(0)
            msvcrt.locking(stream.fileno(), msvcrt.LK_NBLCK, 1)
        except OSError:
            stream.close()
            return False
        self.stream = stream
        return True

    def close(self):
        if self.stream:
            self.stream.close()
            self.stream = None
