"""只读检查已部署页面、HTTP 状态和 WebSocket，不创建任务或修改数据。"""

import argparse
import asyncio
from datetime import datetime, timezone
from html.parser import HTMLParser
import json
from pathlib import Path
from urllib.parse import urljoin, urlsplit, urlunsplit

import httpx
from websockets.asyncio.client import connect


class AssetParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.paths = []

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if tag == "script" and values.get("src"):
            self.paths.append(values["src"])
        if tag == "link" and values.get("rel") == "stylesheet":
            self.paths.append(values["href"])


async def probe(base_url):
    async with httpx.AsyncClient(base_url=base_url, timeout=10) as client:
        page = await client.get('/')
        page.raise_for_status()
        parser = AssetParser()
        parser.feed(page.text)
        if not parser.paths:
            raise RuntimeError("前端入口未引用构建资源")
        for path in parser.paths:
            asset = await client.get(urljoin(base_url, path))
            asset.raise_for_status()
        health_response = await client.get('/api/health')
        status_response = await client.get('/api/status')
        health_response.raise_for_status()
        status_response.raise_for_status()
        health = health_response.json()
        status = status_response.json()
        if health.get("runtime") not in ("ros2", "ros2_embedded") or not health.get("ok"):
            raise RuntimeError("服务未运行在 ROS 2 模式")
        if not status.get("connected") or status.get("requires_review"):
            raise RuntimeError("设备状态未连接或需要核对")

    parsed = urlsplit(base_url)
    ws_url = urlunsplit(("wss" if parsed.scheme == "https" else "ws", parsed.netloc, "/ws/status", "", ""))
    async with connect(ws_url, open_timeout=10) as socket:
        packet = json.loads(await asyncio.wait_for(socket.recv(), timeout=5))
        if packet.get("type") != "status" or packet["robot"].get("runtime") != health["runtime"]:
            raise RuntimeError("WebSocket 状态与 HTTP 运行模式不一致")
    return {
        "checked_at_utc": datetime.now(timezone.utc).isoformat(),
        "base_url": base_url,
        "frontend_assets": parser.paths,
        "health": health,
        "status": status,
        "websocket": "通过",
    }


def main():
    parser = argparse.ArgumentParser(description="检查 ROS 2 上位机部署状态")
    parser.add_argument("--base-url", default="http://127.0.0.1:8016")
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    result = json.dumps(asyncio.run(probe(args.base_url)), ensure_ascii=False, indent=2)
    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(result + "\n", encoding="utf-8")
    print(result)


if __name__ == "__main__":
    main()
