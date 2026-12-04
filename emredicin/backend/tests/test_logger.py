"""Unit tests for the singleton ``RotatingFileLogger`` (disk persistence, filtering, ring buffer)."""

from __future__ import annotations

from pathlib import Path

from almanac_core_py import RotatingFileLogger


class TestRotatingFileLogger:
    """Verifies rotating file output, level filtering, and bounded ring-buffer eviction."""

    def test_writes_to_disk_and_filters_levels(self, tmp_path: Path) -> None:
        log_file = tmp_path / "logs" / "folio12.log"
        logger = RotatingFileLogger.reset_for_tests(log_file, max_bytes=4096, backup_count=2, ring_capacity=50)
        assert RotatingFileLogger.get_instance() is logger

        logger.debug("Engine", "Booting shelf math")
        logger.info("Vault", "Saved 3 pages")
        logger.warn("Sync", "Offline mode")
        logger.error("BinarySerializer", "CRC32 mismatch")

        assert log_file.is_file()
        disk_content = log_file.read_text(encoding="utf-8")
        assert "[Vault] Saved 3 pages" in disk_content
        assert "[BinarySerializer] CRC32 mismatch" in disk_content

        assert len(logger.get_entries()) == 4
        assert len(logger.get_entries(level="ERROR")) == 1
        assert logger.get_entries(level="WARN")[0].scope == "Sync"

    def test_ring_buffer_capacity_eviction_and_file_rotation(self, tmp_path: Path) -> None:
        log_file = tmp_path / "folio12.log"
        logger = RotatingFileLogger.reset_for_tests(log_file, max_bytes=300, backup_count=2, ring_capacity=5)

        for idx in range(25):
            logger.info("LoadTest", f"Entry #{idx:02d} — padding for rotation verification")

        entries = logger.get_entries()
        assert len(entries) == 5
        assert entries[0].message.startswith("Entry #20")
        assert entries[-1].message.startswith("Entry #24")

        rotated = tmp_path / "folio12.log.1"
        assert rotated.is_file()
