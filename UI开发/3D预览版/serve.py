"""仅提供独立测试版静态文件，不连接后端或设备。"""

import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import sys
from urllib.parse import quote, unquote, urlsplit


FOLDER = Path(__file__).resolve().parent
ROOT = FOLDER.parents[1]
sys.path.insert(0, str(ROOT / "teach-studio" / "scripts"))
sys.path.insert(0, str(ROOT))


class PreviewHandler(SimpleHTTPRequestHandler):
    # 仅公开页面与运行资源；历史地址转到同一份文件，避免复制模型。
    board_paths = {
        "/三栏布局/index.html", "/三栏布局/Board.css",
        "/3D预览版/index.html", "/3D预览版/live/Stream.js",
        "/3D预览版/assets/layout.js", "/3D预览版/assets/layout.css",
    }
    allowed_paths = board_paths | {
        "/两栏布局/index.html", "/两栏布局/参考整合版.html", "/两栏布局/参考整合版-优化.html",
        "/三块布局/index.html", "/三块布局/Workbench.css",
        "/四块布局/index.html", "/四块布局/Workbench.css",
    }
    aliases = {
        "/board2": "/三栏布局/index.html",
        "/board2/": "/三栏布局/index.html",
        "/board2/index.html": "/三栏布局/index.html",
        "/board2/Board.css": "/三栏布局/Board.css",
        "/live/index.html": "/3D预览版/index.html",
        "/live/Stream.js": "/3D预览版/live/Stream.js",
        "/assets/layout.js": "/3D预览版/assets/layout.js",
        "/assets/layout.css": "/3D预览版/assets/layout.css",
        "/参考整合版.html": "/两栏布局/参考整合版.html",
        "/参考整合版-优化.html": "/两栏布局/参考整合版-优化.html",
    }

    board2 = False

    def send_head(self):
        url = urlsplit(self.path)
        path = unquote(url.path)
        target = self.aliases.get(path, path)
        if path in {"/", "/index.html"}:
            target = "/三栏布局/index.html" if self.board2 else "/两栏布局/index.html"
        if target not in self.allowed_paths:
            self.send_error(404)
            return None
        if target != path:
            self.send_response(302)
            self.send_header("Location", quote(target) + (f"?{url.query}" if url.query else ""))
            self.send_header("Content-Length", "0")
            self.end_headers()
            return None
        return super().send_head()

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="独立分栏测试版静态预览")
    parser.add_argument("--port", type=int)
    parser.add_argument("--board2", action="store_true", help="打开三栏测试板 2")
    options = parser.parse_args()
    if options.port is None:
        options.port = 8130 if options.board2 else 8129
    from desktop.resources import cpu_limit

    job = cpu_limit()
    if options.board2:
        PreviewHandler.board2 = True
        PreviewHandler.allowed_paths = PreviewHandler.board_paths
    handler = partial(PreviewHandler, directory=str(FOLDER.parent))
    with ThreadingHTTPServer(("127.0.0.1", options.port), handler) as server:
        server.daemon_threads = True
        print(f"独立测试版：http://127.0.0.1:{options.port}/，按Ctrl+C结束。", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
