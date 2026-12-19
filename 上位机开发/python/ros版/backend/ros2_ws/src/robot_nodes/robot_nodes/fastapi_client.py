"""FastAPI HTTP 客户端，供 ROS 2 桥接节点调用。"""

import json
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


class FastApiClient:
    """使用 Python 标准库访问上位机 HTTP 接口。"""

    def __init__(self, base_url="http://127.0.0.1:8016", timeout=2.0):
        self.base_url = base_url.rstrip("/")
        self.timeout = float(timeout)

    def request(self, path, method="GET", payload=None):
        data = None
        headers = {"Accept": "application/json"}
        if payload is not None:
            data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            headers["Content-Type"] = "application/json"
        request = Request(self.base_url + path, data=data, headers=headers, method=method)
        try:
            with urlopen(request, timeout=self.timeout) as response:
                return json.loads(response.read().decode("utf-8"))
        except (HTTPError, URLError, TimeoutError, ValueError) as exc:
            raise RuntimeError(f"FastAPI 请求失败：{path}：{exc}") from exc

    def health(self):
        return self.request("/api/health")

    def status(self):
        return self.request("/api/status")

    def run_program(self, program_id, options):
        return self.request(f"/api/programs/{int(program_id)}/run", "POST", options)

    def control_task(self, task_id, command):
        return self.request(f"/api/tasks/{task_id}/control", "POST", {"command": command})
