"""Thread-safe, path-confined file repository persisting MEMORİA ``.almn`` and ``.json`` archives."""

from __future__ import annotations

import os
import tempfile
import threading
from datetime import datetime, timezone
from pathlib import Path

from almanac_core_py.domain.models import AlmanacSnapshot, MonthBookModel
from almanac_core_py.errors import InvalidBoundsError
from almanac_core_py.logging.logger import RotatingFileLogger
from almanac_core_py.serialization.binary_serializer import BinarySerializer
from almanac_core_py.serialization.json_serializer import JsonSerializer

MIN_YEAR = 1970
MAX_YEAR = 2199


class AlmanacRepository:
    """File-backed persistence layer storing canonical ``.almn`` binary and ``.json`` backups.

    All file paths are strictly confined inside ``data_dir`` to prevent path traversal,
    and writes use atomic temp-file replacement so concurrent requests cannot corrupt
    stored archives.
    """

    def __init__(self, data_dir: str | Path = "data") -> None:
        self.__data_dir = Path(data_dir).resolve()
        self.__data_dir.mkdir(parents=True, exist_ok=True)
        self.__lock = threading.RLock()
        self.__binary = BinarySerializer()
        self.__json = JsonSerializer()

    @property
    def data_dir(self) -> Path:
        """Returns the resolved root directory where archive files are stored."""
        return self.__data_dir

    @staticmethod
    def validate_year(year: int) -> int:
        """Validates that an edition year falls within ``[1970, 2199]``."""
        if isinstance(year, bool) or not isinstance(year, int) or not (MIN_YEAR <= year <= MAX_YEAR):
            raise InvalidBoundsError("year", int(year) if isinstance(year, int) else -1, MIN_YEAR, MAX_YEAR)
        return year

    def _safe_path(self, filename: str) -> Path:
        """Resolves a filename inside ``data_dir`` and rejects any path traversal attempt."""
        candidate = (self.__data_dir / filename).resolve()
        if candidate.parent != self.__data_dir:
            raise ValueError(f"Refused path outside repository root: {filename!r}")
        return candidate

    def _atomic_write_bytes(self, target: Path, payload: bytes) -> None:
        fd, tmp_name = tempfile.mkstemp(prefix=".tmp_folio12_", dir=str(self.__data_dir))
        try:
            with os.fdopen(fd, "wb") as handle:
                handle.write(payload)
                handle.flush()
                os.fsync(handle.fileno())
            os.replace(tmp_name, target)
        except Exception:
            if os.path.exists(tmp_name):
                os.unlink(tmp_name)
            raise

    def load(self, year: int | None = None) -> AlmanacSnapshot:
        """Loads the snapshot for ``year`` (or the latest saved edition when ``year`` is ``None``)."""
        logger = RotatingFileLogger.get_instance()
        with self.__lock:
            if year is not None:
                valid_year = self.validate_year(year)
                candidates = [
                    (self._safe_path(f"almanac_{valid_year}.almn"), "binary"),
                    (self._safe_path(f"almanac_{valid_year}.json"), "json"),
                ]
            else:
                valid_year = datetime.now(timezone.utc).year
                candidates = [
                    (self._safe_path("almanac.almn"), "binary"),
                    (self._safe_path("almanac.json"), "json"),
                ]

            for path, kind in candidates:
                if not path.is_file():
                    continue
                try:
                    if kind == "binary":
                        return self.__binary.deserialize(path.read_bytes())
                    return self.__json.deserialize(path.read_text(encoding="utf-8"))
                except Exception as exc:
                    logger.warn("AlmanacRepository", f"Fallback after failed read of {path.name}: {exc}")

            return AlmanacSnapshot(year=valid_year, pages=[])

    def save(self, snapshot: AlmanacSnapshot) -> tuple[bytes, str]:
        """Persists ``snapshot`` as both ``.almn`` binary and ``.json`` backup atomically.

        Returns:
            Tuple of ``(binary_bytes, json_text)`` matching what was written to disk.
        """
        valid_year = self.validate_year(snapshot.year)
        binary_bytes = self.__binary.serialize(snapshot)
        json_text = self.__json.serialize(snapshot)
        json_bytes = json_text.encode("utf-8")

        with self.__lock:
            self._atomic_write_bytes(self._safe_path(f"almanac_{valid_year}.almn"), binary_bytes)
            self._atomic_write_bytes(self._safe_path(f"almanac_{valid_year}.json"), json_bytes)
            self._atomic_write_bytes(self._safe_path("almanac.almn"), binary_bytes)
            self._atomic_write_bytes(self._safe_path("almanac.json"), json_bytes)

        crc = self.__binary.compute_crc32(binary_bytes[:-4])
        RotatingFileLogger.get_instance().info(
            "AlmanacRepository",
            f"Persisted edition {valid_year} ({len(snapshot.pages)} pages, {len(binary_bytes)}B .almn, CRC32=0x{crc:08X})",
        )
        return binary_bytes, json_text

    def load_books(self, year: int | None = None) -> list[MonthBookModel]:
        """Loads all 12 ``MonthBookModel`` volumes (360 pages) for search and analytics."""
        snapshot = self.load(year=year)
        return MonthBookModel.build_year_books(snapshot)
