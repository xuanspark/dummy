"""后端配置；ROS 2 不可用时禁止静默切换运行模式。"""

from dataclasses import dataclass
import os
from pathlib import Path


@dataclass(frozen=True)
class Settings:
    database_path: Path
    runtime: str
    allow_test_runtime: bool = False

    @classmethod
    def from_environment(cls):
        default_path = Path(__file__).resolve().parents[1] / "data" / "teach.db"
        return cls(
            Path(os.environ.get("TEACH_DB_PATH", str(default_path))),
            os.environ.get("TEACH_RUNTIME", "ros2_embedded"),
        )
