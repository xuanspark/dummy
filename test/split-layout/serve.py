"""仅提供独立测试版静态文件，不连接后端或设备。"""

import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import sys
from urllib.parse import unquote, urlsplit


FOLDER = Path(__file__).resolve().parent
ROOT = FOLDER.parents[1]
sys.path.insert(0, str(ROOT / "teach-studio" / "scripts"))
sys.path.insert(0, str(ROOT))


class PreviewHandler(SimpleHTTPRequestHandler):
    allowed_paths = {"/", "/index.html", "/参考整合版.html", "/参考整合版-优化.html", "/assets/layout.js", "/assets/layout.css"}

    def do_GET(self):
        path = unquote(urlsplit(self.path).path)
        if path not in self.allowed_paths:
            self.send_error(404)
            return
        super().do_GET()

    def do_HEAD(self):
        path = unquote(urlsplit(self.path).path)
        if path not in self.allowed_paths:
            self.send_error(404)
            return
        super().do_HEAD()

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
        PreviewHandler.allowed_paths = {"/board2/index.html", "/board2/Board.css",
                                        "/assets/layout.js", "/assets/layout.css"}
    handler = partial(PreviewHandler, directory=str(FOLDER))
    with ThreadingHTTPServer(("127.0.0.1", options.port), handler) as server:
        server.daemon_threads = True
        entry = "/board2/index.html" if options.board2 else "/"
        print(f"独立测试版：http://127.0.0.1:{options.port}{entry}，按Ctrl+C结束。", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
