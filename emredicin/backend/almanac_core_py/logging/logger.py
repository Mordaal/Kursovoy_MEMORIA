"""Singleton ``RotatingFileLogger`` backed by ``logging.handlers.RotatingFileHandler`` and a 500-entry ring buffer."""

from __future__ import annotations

import logging
import threading
import time
from collections import deque
from dataclasses import dataclass
from logging.handlers import RotatingFileHandler
from pathlib import Path
from typing import Final, Literal

LogLevel = Literal["DEBUG", "INFO", "WARN", "ERROR"]

_LEVEL_MAP: Final[dict[LogLevel, int]] = {
    "DEBUG": logging.DEBUG,
    "INFO": logging.INFO,
    "WARN": logging.WARNING,
    "ERROR": logging.ERROR,
}


@dataclass(frozen=True, slots=True)
class LogEntry:
    """Structured immutable log record mirrored to both disk and the in-memory ring buffer."""

    id: int
    timestamp: int
    level: LogLevel
    scope: str
    message: str

    def to_wire_dict(self) -> dict[str, object]:
        """Serializes to camelCase dict matching the TypeScript ``LogEntry`` contract."""
        return {
            "id": self.id,
            "timestamp": self.timestamp,
            "level": self.level,
            "scope": self.scope,
            "message": self.message,
        }


class RotatingFileLogger:
    """Singleton production logger combining rotating file persistence and an in-memory ring buffer."""

    __instance: RotatingFileLogger | None = None
    __lock: threading.Lock = threading.Lock()

    def __init__(
        self,
        log_path: str | Path = "logs/folio12.log",
        max_bytes: int = 512_000,
        backup_count: int = 3,
        ring_capacity: int = 500,
    ) -> None:
        self.__log_path = Path(log_path)
        self.__log_path.parent.mkdir(parents=True, exist_ok=True)
        self.__ring: deque[LogEntry] = deque(maxlen=max(1, ring_capacity))
        self.__next_id = 1
        self.__entry_lock = threading.Lock()

        logger_name = f"folio12.almanac.{id(self)}"
        self.__py_logger = logging.getLogger(logger_name)
        self.__py_logger.setLevel(logging.DEBUG)
        self.__py_logger.propagate = False

        self.__handler = RotatingFileHandler(
            filename=str(self.__log_path),
            maxBytes=max_bytes,
            backupCount=backup_count,
            encoding="utf-8",
        )
        self.__handler.setFormatter(
            logging.Formatter("[%(asctime)s] [%(levelname)-5s] %(message)s", "%Y-%m-%dT%H:%M:%S")
        )
        self.__py_logger.addHandler(self.__handler)

    @classmethod
    def get_instance(cls, log_path: str | Path = "logs/folio12.log") -> RotatingFileLogger:
        """Returns the process-wide ``RotatingFileLogger`` singleton."""
        with cls.__lock:
            if cls.__instance is None:
                cls.__instance = cls(log_path=log_path)
            return cls.__instance

    @classmethod
    def reset_for_tests(
        cls,
        log_path: str | Path,
        max_bytes: int = 512_000,
        backup_count: int = 3,
        ring_capacity: int = 500,
    ) -> RotatingFileLogger:
        """Re-initializes the singleton with an isolated temporary file for testing."""
        with cls.__lock:
            if cls.__instance is not None:
                cls.__instance.close()
            cls.__instance = cls(
                log_path=log_path,
                max_bytes=max_bytes,
                backup_count=backup_count,
                ring_capacity=ring_capacity,
            )
            return cls.__instance

    @property
    def log_path(self) -> Path:
        """Returns the active rotating log file path."""
        return self.__log_path

    def log(self, level: LogLevel, scope: str, message: str) -> LogEntry:
        """Appends a structured log record to both the rotating file and the in-memory ring buffer."""
        normalized_level: LogLevel = level if level in _LEVEL_MAP else "INFO"
        with self.__entry_lock:
            entry = LogEntry(
                id=self.__next_id,
                timestamp=int(time.time() * 1000),
                level=normalized_level,
                scope=scope.strip() or "System",
                message=str(message),
            )
            self.__next_id += 1
            self.__ring.append(entry)
            self.__py_logger.log(_LEVEL_MAP[normalized_level], "[%s] %s", entry.scope, entry.message)
            self.__handler.flush()
            return entry

    def debug(self, scope: str, message: str) -> LogEntry:
        return self.log("DEBUG", scope, message)

    def info(self, scope: str, message: str) -> LogEntry:
        return self.log("INFO", scope, message)

    def warn(self, scope: str, message: str) -> LogEntry:
        return self.log("WARN", scope, message)

    def error(self, scope: str, message: str) -> LogEntry:
        return self.log("ERROR", scope, message)

    def get_entries(self, level: str | None = None) -> list[LogEntry]:
        """Returns ring-buffer entries, optionally filtered by level (``DEBUG``, ``INFO``, ``WARN``, ``ERROR``)."""
        with self.__entry_lock:
            items = list(self.__ring)
        if not level or level.upper() == "ALL":
            return items
        target = level.upper()
        return [e for e in items if e.level == target]

    def clear(self) -> None:
        """Clears the in-memory ring buffer without truncating archived log files."""
        with self.__entry_lock:
            self.__ring.clear()

    def close(self) -> None:
        """Flushes and closes the underlying ``RotatingFileHandler``."""
        self.__py_logger.removeHandler(self.__handler)
        self.__handler.close()
