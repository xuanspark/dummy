"""验证历史工具修复，不连接串口、不执行设备运动。"""

from pathlib import Path
import os
import subprocess
import sys

import pytest


ROOT = Path(__file__).resolve().parents[1]


def local_folder(folder):
    # 本地备份不随仓库发布，缺少副本时明确跳过对应测试。
    return pytest.param(folder, marks=pytest.mark.skipif(
        not (ROOT / folder).is_dir(), reason="本地工具副本不存在",
    ))


@pytest.mark.parametrize("folder", [
    "3.Software/simple-cli",
    local_folder("1.Dummy V2任同学整理/3.Software/simple-cli"),
    local_folder("dummy-backup/3.Software/simple-cli"),
])
def test_chart_opens_without_implicit_serial_connection(folder, tmp_path):
    source = """
import sys
from unittest.mock import patch
sys.path.insert(0, sys.argv[1])
from PyQt5.QtWidgets import QApplication
from PyQt5.QtCore import QTimer
import chatgpt_gui
app = QApplication([])
with patch('serial.Serial', side_effect=AssertionError('Unexpected serial open')):
    window = chatgpt_gui.MainWindow()
    window.show()
    window.update_chart()
    assert window.serial_port is None
    QTimer.singleShot(100, window.close)
    QTimer.singleShot(300, app.quit)
    app.exec_()
"""
    result = subprocess.run(
        [sys.executable, "-X", "utf8", "-c", source, str(ROOT / folder)],
        cwd=tmp_path, env={**os.environ, "QT_QPA_PLATFORM": "offscreen"},
        capture_output=True, text=True, encoding="utf-8", timeout=15,
    )
    assert result.returncode == 0, result.stdout + result.stderr


@pytest.mark.parametrize("folder", [
    "3.Software/CLI-Tool",
    local_folder("1.Dummy V2任同学整理/3.Software/CLI-Tool"),
    local_folder("dummy-backup/3.Software/CLI-Tool"),
])
def test_crc_and_delayed_event(folder, tmp_path):
    source = """
import sys
sys.path.insert(0, sys.argv[1])
from fibre.protocol import calc_crc8
from fibre.utils import Event
assert calc_crc8(0x42, 0x12) == calc_crc8(0x42, bytes([0x12]))
assert calc_crc8(0x42, b'') == 0x42
event = Event()
observed = []
event.subscribe(lambda: observed.append(True))
event.trigger_after(0.02)
event.wait(2)
assert observed == [True]
event.trigger_after(0.01)
event.wait(2)
assert observed == [True]
"""
    result = subprocess.run(
        [sys.executable, "-X", "utf8", "-c", source, str(ROOT / folder)],
        cwd=tmp_path, capture_output=True, text=True, encoding="utf-8", timeout=15,
    )
    assert result.returncode == 0, result.stdout + result.stderr


@pytest.mark.parametrize("folder", ["src", "decompiled"])
def test_recovered_gui_first_start_and_quoted_config(folder, tmp_path):
    source = """
import sys
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0, sys.argv[1])
from PyQt5.QtWidgets import QApplication
from PyQt5.QtCore import QTimer
import main_NEW_NOTEBOOK as module
app = QApplication([])
with patch('serial.Serial', side_effect=AssertionError('Unexpected serial open')):
    window = module.MainWindow()
    window.show()
    window.config.set('UI', 'Teaching_time_interval_ms', '"200"')
    window.update_ui_from_config()
    assert window.Teaching_time_interval == 200
    assert callable(window.thread)
    assert window.serial is None
    window.grab().save(str(Path.cwd() / 'window.png'))
    QTimer.singleShot(200, window.close)
    QTimer.singleShot(500, app.quit)
    app.exec_()
assert (Path.cwd() / 'config/settings.ini').is_file()
"""
    result = subprocess.run(
        [sys.executable, "-X", "utf8", "-c", source, str(ROOT / "recovered" / folder)],
        cwd=tmp_path, env={**os.environ, "QT_QPA_PLATFORM": "offscreen"},
        capture_output=True, text=True, encoding="utf-8", timeout=30,
    )
    assert result.returncode == 0, result.stdout + result.stderr
