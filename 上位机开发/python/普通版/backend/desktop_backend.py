"""普通版桌面内嵌本地运行器；启动时不打开设备。"""

import os
from pathlib import Path

from app.config import Settings
from app.main import create_app


EDITION = "local"
APP_VERSION = "3.1.10"
DATA_NAMESPACE = "python-local"
TITLE = "T3 机械臂控制台 · 普通版"


def download_directory():
    root = Path(os.environ.get("USERPROFILE") or Path.home())
    return Path(os.environ.get("T3_DOWNLOADS_DIR") or (root / "Downloads"))


def create_backend(data_dir, origin, export_directory=None):
    settings = Settings(data_dir / "teach.db", "serial")
    directory = export_directory or (data_dir / "logs")
    directory.mkdir(parents=True, exist_ok=True)
    return create_app(settings, serve_frontend=False, log_export_directory=directory)


async def status_for_exit(app):
    return app.state.runtime.status()
