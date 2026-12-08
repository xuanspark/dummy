"""从真实 ROS 安装导出编辑器解析资料，并校验后导入本地缓存。"""

import argparse
import hashlib
import io
import json
import os
from pathlib import Path, PurePosixPath
import sys
import tarfile


REQUIRED = (
    "rclpy/__init__.py",
    "launch/__init__.py",
    "robot_interfaces/msg/__init__.py",
)


def export_snapshot(output, ros_root, install_root):
    roots = (ros_root.resolve(), install_root.resolve())
    sources = {}
    for entry in reversed(sys.path):
        folder = Path(entry).resolve()
        if not folder.is_dir() or not any(folder.is_relative_to(root) for root in roots):
            continue
        for path in folder.rglob("*"):
            if path.is_file() and (path.suffix in (".py", ".pyi") or path.name == "py.typed"):
                sources[path.relative_to(folder).as_posix()] = path
    if any(name not in sources for name in REQUIRED):
        raise RuntimeError("缺少真实 ROS 库或生成接口，请先加载 ROS 环境并构建工作区")
    manifest = {
        "purpose": "editor-only",
        "python": sys.version,
        "ros_distro": os.environ.get("ROS_DISTRO"),
        "roots": [str(root) for root in roots],
        "files": [],
    }
    with tarfile.open(output, "w:gz") as archive:
        for name, source in sorted(sources.items()):
            data = source.read_bytes()
            info = tarfile.TarInfo("site-packages/" + name)
            info.size = len(data)
            archive.addfile(info, io.BytesIO(data))
            manifest["files"].append({
                "path": name, "source": str(source),
                "sha256": hashlib.sha256(data).hexdigest(),
            })
        data = (json.dumps(manifest, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
        info = tarfile.TarInfo("manifest.json")
        info.size = len(data)
        archive.addfile(info, io.BytesIO(data))
    print(f"已导出 {len(sources)} 个真实源码文件：{output}")


def import_snapshot(source, destination):
    if destination.exists():
        raise RuntimeError("目标已存在，请使用新的快照目录，避免覆盖或遗留旧接口")
    files = {}
    with tarfile.open(source, "r:gz") as archive:
        for member in archive:
            path = PurePosixPath(member.name)
            if not member.isfile() or path.is_absolute() or ".." in path.parts or "\\" in member.name or any(":" in part for part in path.parts):
                raise ValueError("归档包含不安全的路径或链接")
            if member.name != "manifest.json" and (not path.parts or path.parts[0] != "site-packages"):
                raise ValueError("归档包含编辑器资料以外的文件")
            if member.name in files:
                raise ValueError("归档包含重复路径")
            stream = archive.extractfile(member)
            if stream is None:
                raise ValueError("无法读取归档文件")
            files[member.name] = stream.read()
    manifest = json.loads(files["manifest.json"])
    expected = {"manifest.json"}
    for item in manifest["files"]:
        name = "site-packages/" + item["path"]
        expected.add(name)
        if hashlib.sha256(files[name]).hexdigest() != item["sha256"]:
            raise ValueError("归档文件哈希与来源清单不一致")
    if expected != set(files) or any("site-packages/" + name not in files for name in REQUIRED):
        raise ValueError("归档文件清单不完整")
    destination.mkdir(parents=True)
    for name, data in files.items():
        path = destination / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    print(f"已校验并导入 {len(files) - 1} 个文件：{destination / 'site-packages'}")
    print("此目录仅用于编辑器解析；运行 ROS 仍需真实 Linux ROS 环境")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    export = commands.add_parser("export", help="在真实 ROS 环境导出")
    export.add_argument("--output", type=Path, required=True)
    export.add_argument("--ros-root", type=Path, default=Path("/opt/ros/humble"))
    export.add_argument("--install-root", type=Path, required=True)
    receive = commands.add_parser("import", help="校验并导入编辑器缓存")
    receive.add_argument("source", type=Path)
    receive.add_argument("destination", type=Path)
    args = parser.parse_args()
    if args.command == "export":
        export_snapshot(args.output, args.ros_root, args.install_root)
    else:
        import_snapshot(args.source, args.destination)


if __name__ == "__main__":
    main()
