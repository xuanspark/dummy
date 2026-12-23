from pathlib import Path

from desktop import data_directory
from desktop_backend import download_directory


def test_desktop_data_directory_is_versioned(monkeypatch, tmp_path):
    monkeypatch.setenv("LOCALAPPDATA", str(tmp_path))
    monkeypatch.setenv("T3_DATA_DIR", str(tmp_path / "shared-override"))

    expected = tmp_path / "T3" / "python-local" / "v3.1.10"
    assert data_directory(False) == expected
    assert data_directory(True) == tmp_path / "shared-override"

def test_download_directory_uses_userprofile(monkeypatch, tmp_path):
    monkeypatch.setenv("USERPROFILE", str(tmp_path))
    monkeypatch.delenv("T3_DOWNLOADS_DIR", raising=False)
    assert download_directory() == tmp_path / "Downloads"
