"""普通版桌面内嵌本地运行器；启动时不打开设备。"""

from app.config import Settings
from app.main import create_app


EDITION = "local"
APP_VERSION = "3.0.14"
DATA_NAMESPACE = "python-local"
TITLE = "T3 机械臂控制台 · 普通版"


def create_backend(data_dir, origin):
    settings = Settings(data_dir / "teach.db", "serial")
    return create_app(settings, serve_frontend=False)


async def status_for_exit(app):
    return app.state.runtime.status()
