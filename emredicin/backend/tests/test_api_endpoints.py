"""End-to-end FastAPI ``TestClient`` tests covering all MEMORİA REST endpoints."""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from almanac_core_py import BinarySerializer, RotatingFileLogger
from app.main import create_app


@pytest.fixture()
def client(tmp_path: Path) -> TestClient:
    """Creates an isolated FastAPI TestClient backed by temporary data and log directories."""
    log_path = tmp_path / "logs" / "folio12.log"
    data_dir = tmp_path / "data"
    RotatingFileLogger.reset_for_tests(log_path)
    application = create_app(data_dir=data_dir, log_path=log_path)
    with TestClient(application) as test_client:
        yield test_client


def _sample_snapshot() -> dict[str, object]:
    return {
        "version": 1,
        "year": 2026,
        "exportedAt": 1767225600000,
        "pages": [
            {
                "monthIndex": 1,
                "pageNumber": 14,
                "title": "Февраль — защита курсовой",
                "body": "[ ] Export .almn #курсовая @10:30 !high",
                "priority": "high",
                "updatedAt": 1769558400000,
                "bookmark": {
                    "colorHex": "#1F3FB0",
                    "label": "Defense",
                    "reminderHour": 10,
                    "reminderMinute": 30,
                    "armed": True,
                },
            }
        ],
    }


def test_health_and_localized_messages(client: TestClient) -> None:
    resp = client.get("/api/health", headers={"Accept-Language": "ru-RU"})
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["engine"] == "python-fastapi"
    assert data["library"] == "almanac_core_py"
    assert data["locale"] == "ru"


def test_put_get_almanac_and_binary_round_trip(client: TestClient) -> None:
    put_resp = client.put("/api/almanac", json=_sample_snapshot())
    assert put_resp.status_code == 200
    assert len(put_resp.json()["crc32"]) == 8

    get_resp = client.get("/api/almanac?year=2026")
    assert get_resp.status_code == 200
    assert len(get_resp.json()["pages"]) == 1

    export_resp = client.post("/api/export/binary?year=2026")
    assert export_resp.status_code == 200
    assert export_resp.content[:4] == b"ALMN"
    assert "X-CRC32" in export_resp.headers

    # Valid import succeeds
    import_ok = client.post(
        "/api/import/binary",
        content=export_resp.content,
        headers={"Content-Type": "application/octet-stream"},
    )
    assert import_ok.status_code == 200
    assert import_ok.json()["pages"][0]["title"] == "Февраль — защита курсовой"

    # 1-bit tampered .almn is rejected with localized 400
    tampered = bytearray(export_resp.content)
    tampered[12] ^= 0x01
    import_bad = client.post(
        "/api/import/binary?lang=tr",
        content=bytes(tampered),
        headers={"Content-Type": "application/octet-stream"},
    )
    assert import_bad.status_code == 400
    assert "CRC32" in import_bad.json()["detail"]


def test_json_export_import_and_search(client: TestClient) -> None:
    assert client.put("/api/almanac", json=_sample_snapshot()).status_code == 200

    json_export = client.post("/api/export/json?year=2026")
    assert json_export.status_code == 200
    assert "application/json" in json_export.headers["content-type"]

    json_import = client.post(
        "/api/import/json",
        content=json_export.content,
        headers={"Content-Type": "application/json"},
    )
    assert json_import.status_code == 200
    assert len(json_import.json()["pages"]) == 1

    search_regex = client.post("/api/search", json={"query": "курсовой", "strategy": "regex", "year": 2026})
    assert search_regex.status_code == 200
    assert search_regex.json()["count"] == 1

    search_color = client.post("/api/search", json={"query": "#1F3FB0", "strategy": "color", "year": 2026})
    assert search_color.status_code == 200
    assert search_color.json()["count"] == 1

    search_bad = client.post("/api/search", json={"query": "[unclosed", "strategy": "regex", "year": 2026})
    assert search_bad.status_code == 200
    assert search_bad.json()["error"] is not None


def test_logs_inspection_ingestion_and_download(client: TestClient) -> None:
    post_log = client.post(
        "/api/logs",
        json={"level": "INFO", "scope": "ShelfEngine", "message": "Opened February volume"},
    )
    assert post_log.status_code == 200

    logs_resp = client.get("/api/logs?level=INFO")
    assert logs_resp.status_code == 200
    entries = logs_resp.json()["entries"]
    assert any("Opened February volume" in e["message"] for e in entries)

    dl_resp = client.get("/api/logs/download")
    assert dl_resp.status_code == 200
    assert "Opened February volume" in dl_resp.text
    assert BinarySerializer.compute_crc32(b"123456789") == 0xCBF43926
