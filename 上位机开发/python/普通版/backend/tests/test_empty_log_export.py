from pathlib import Path

from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app


def test_export_logs_writes_file_for_empty_log_state(tmp_path):
    app = create_app(Settings(tmp_path / "teach.db", "local_simulation"))
    with TestClient(app) as client:
        response = client.post(
            "/api/logs/export",
            json={"filename": "empty-log.txt", "content": "no logs"},
        )
    assert response.status_code == 200
    exported = Path(response.json()["path"])
    assert exported.exists()
    assert exported.read_text(encoding="utf-8-sig") == "no logs\n"
