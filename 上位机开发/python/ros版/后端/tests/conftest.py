"""每个测试使用独立空数据库，不清理或复用用户业务数据。"""

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app


@pytest.fixture
def client(tmp_path):
    settings = Settings(tmp_path / "test.db", "local_simulation", allow_test_runtime=True)
    with TestClient(create_app(settings)) as instance:
        yield instance


@pytest.fixture
def point_data():
    return {"joints_deg": [0, 0, 90, 0, 0, 0], "hand_action": "none", "speed": 5.0}
