"""打包当前ROS实机验证所需代码；排除数据库、日志、凭据与缓存。"""

import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import tarfile


VERSION = "1.0.0"
SOURCE_ROOTS = (
    "teach-studio/backend/app",
    "teach-studio/ros2_ws/src/robot_core",
    "teach-studio/ros2_ws/src/robot_nodes",
    "teach-studio/ros2_ws/src/robot_interfaces",
    "shared/device/robot_link",
    "teach-studio/frontend/dist",
)
SOURCE_FILES = (
    "teach-studio/backend/requirements.txt",
    "test/paper_serial_tunnel.py",
    "test/paper_ros_nodes.py",
)


def main():
    parser = argparse.ArgumentParser(description="ROS实机验证代码包")
    parser.add_argument("--archive", type=Path, required=True)
    parser.add_argument("--manifest", type=Path, required=True)
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    files = {root / name for name in SOURCE_FILES}
    for name in SOURCE_ROOTS:
        folder = root / name
        files.update(path for path in folder.rglob("*") if path.is_file())
    files = sorted(
        path for path in files
        if not {"__pycache__", ".pytest_cache", "node_modules", "build", "*.egg-info"}.intersection(path.parts)
        and path.suffix not in {".pyc", ".pyo", ".db", ".sqlite", ".sqlite3"}
        and not any(part.endswith(".egg-info") for part in path.parts)
    )
    args.archive.parent.mkdir(parents=True, exist_ok=True)
    args.manifest.parent.mkdir(parents=True, exist_ok=True)
    rows = []
    with tarfile.open(args.archive, "x:gz") as archive:
        for path in files:
            name = path.relative_to(root).as_posix()
            content = path.read_bytes()
            rows.append({"path": name, "size": len(content), "sha256": hashlib.sha256(content).hexdigest()})
            archive.add(path, arcname=name, recursive=False)
    result = {
        "version": VERSION,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "archive_sha256": hashlib.sha256(args.archive.read_bytes()).hexdigest(),
        "files": rows,
    }
    with args.manifest.open("x", encoding="utf-8") as stream:
        stream.write(json.dumps(result, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps({"files": len(rows), "archive_sha256": result["archive_sha256"]}))


if __name__ == "__main__":
    main()
