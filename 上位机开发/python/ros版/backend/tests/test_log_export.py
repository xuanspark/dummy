"""桌面日志导出应写入 ROS 版独立数据目录，并返回实际文件路径。"""

from pathlib import Path

from fastapi.testclient import TestClient

from desktop_backend import create_backend


def test_export_logs_writes_file_and_returns_path(tmp_path):
    app = create_backend(tmp_path, "http://127.0.0.1:18080")
    with TestClient(app) as client:
        response = client.post(
            "/api/logs/export",
            json={"filename": "机械臂日志-测试.txt", "content": "最新\n最早"},
        )
    assert response.status_code == 200
    exported = Path(response.json()["path"])
    assert exported == tmp_path / "logs" / "机械臂日志-测试.txt"
    assert exported.read_text(encoding="utf-8-sig") == "最新\n最早\n"
