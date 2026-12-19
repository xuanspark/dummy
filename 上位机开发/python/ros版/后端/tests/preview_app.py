"""仅供页面验收的显式模拟夹具；正式入口仍为 app.main:app。"""

from datetime import datetime
from pathlib import Path

from app.config import Settings
from app.main import create_app


def create_preview_app():
    root = Path(__file__).resolve().parents[2]
    session = datetime.now().strftime("%Y%m%d-%H%M%S-%f")
    return create_app(Settings(
        root / "artifacts" / f"ui-{session}" / "teach.db",
        "local_simulation",
        allow_test_runtime=True,
    ))
