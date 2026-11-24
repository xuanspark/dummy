"""普通版后端配置。"""

from dataclasses import dataclass
import os
from pathlib import Path


@dataclass(frozen=True)
class Settings:
    database_path: Path
    runtime: str = "local_simulation"

    @classmethod
    def from_environment(cls):
        default_path = Path(__file__).resolve().parents[1] / "data" / "teach.db"
        return cls(
            Path(os.environ.get("TEACH_DB_PATH", str(default_path))),
            os.environ.get("TEACH_RUNTIME", "local_simulation"),
        )
