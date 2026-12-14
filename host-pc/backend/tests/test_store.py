"""验证持久化、修改冲突、任务快照与重启恢复。"""

import pytest

from app.core.store import Store


def test_program_persistence_and_order(tmp_path, point_data):
    store = Store(tmp_path / "test.db")
    second = {**point_data, "joints_deg": [10, 0, 90, 0, 0, 0]}
    program = store.save_program("测试程序", "中文备注", [point_data, second])
    loaded = Store(store.path).get_program(program["id"])
    assert loaded["note"] == "中文备注"
    assert [point["joints_deg"][0] for point in loaded["points"]] == [0, 10]


def test_delete_program_removes_points(tmp_path, point_data):
    store = Store(tmp_path / "test.db")
    program = store.save_program("待删除程序", "", [point_data])
    assert store.delete_program(program["id"]) == {"id": program["id"], "deleted": True}
    with pytest.raises(KeyError):
        store.get_program(program["id"])


def test_invalid_update_and_name_conflict_keep_old_data(tmp_path, point_data):
    store = Store(tmp_path / "test.db")
    old = store.save_program("原程序", "", [point_data])
    store.save_program("其他程序", "", [])
    with pytest.raises(ValueError):
        store.save_program("其他程序", "", [], old["id"], old["revision"])
    with pytest.raises(ValueError):
        store.save_program("新名字", "", [{**point_data, "speed": 0}], old["id"], old["revision"])
    assert store.get_program(old["id"]) == old


def test_revision_conflict(tmp_path, point_data):
    store = Store(tmp_path / "test.db")
    old = store.save_program("程序", "", [point_data])
    updated = store.save_program("程序", "已更新", [point_data], old["id"], old["revision"])
    with pytest.raises(ValueError):
        store.save_program("程序", "过期修改", [], old["id"], old["revision"])
    assert store.get_program(old["id"]) == updated


def test_task_snapshot_does_not_follow_program_edits(tmp_path, point_data):
    store = Store(tmp_path / "test.db")
    program = store.save_program("程序", "", [point_data])
    task_id = store.create_task({"program": program}, "test")
    store.save_program("程序", "新版本", [], program["id"], program["revision"])
    assert len(store.get_task(task_id)["snapshot"]["program"]["points"]) == 1


def test_recovery_marks_only_incomplete_tasks(tmp_path):
    store = Store(tmp_path / "test.db")
    running = store.create_task({}, "test")
    done = store.create_task({}, "test")
    store.event(done, {"state": "succeeded"})
    store.recover()
    assert store.get_task(running)["state"] == "interrupted"
    assert store.get_task(done)["state"] == "succeeded"
    store.event(running, {"state": "running"})
    assert store.get_task(running)["state"] == "interrupted"


def test_settings_are_validated_and_persisted(tmp_path):
    store = Store(tmp_path / "test.db")
    store.save_settings({"edit_speed_limit": 3, "record_interval_ms": 500})
    assert Store(store.path).get_settings()["record_interval_ms"] == 500
    with pytest.raises(ValueError):
        store.save_settings({"edit_speed_limit": 0})
    with pytest.raises(ValueError):
        store.save_settings({"unknown": 1})
