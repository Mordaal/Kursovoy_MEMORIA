"""Abstract Strategy & Template Method base class for Almanac serializers."""

from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Generic, TypeVar

from ..domain.models import AlmanacSnapshot
from ..errors import SerializationError

TOutput = TypeVar("TOutput", str, bytes)


class AbstractSerializer(ABC, Generic[TOutput]):
    """Abstract Strategy + Template Method base for interchangeable archive formats."""

    @property
    @abstractmethod
    def format_name(self) -> str:
        """Human-readable format name."""

    @property
    @abstractmethod
    def file_extension(self) -> str:
        """Canonical file extension (e.g., ``.json`` or ``.almn``)."""

    @property
    @abstractmethod
    def mime_type(self) -> str:
        """HTTP Content-Type MIME string."""

    def serialize(self, snapshot: AlmanacSnapshot) -> TOutput:
        """Template Method validating ``snapshot`` before delegating to ``_encode``."""
        self.validate_snapshot(snapshot)
        return self._encode(snapshot)

    def deserialize(self, raw: TOutput) -> AlmanacSnapshot:
        """Template Method delegating to ``_decode`` and validating the resulting snapshot."""
        snapshot = self._decode(raw)
        self.validate_snapshot(snapshot)
        return snapshot

    @abstractmethod
    def _encode(self, snapshot: AlmanacSnapshot) -> TOutput:
        """Format-specific encoding hook."""

    @abstractmethod
    def _decode(self, raw: TOutput) -> AlmanacSnapshot:
        """Format-specific decoding hook."""

    @staticmethod
    def validate_snapshot(snapshot: AlmanacSnapshot) -> None:
        """Validates core invariants shared by all archive formats."""
        if not isinstance(snapshot, AlmanacSnapshot):
            raise SerializationError("Snapshot must be an AlmanacSnapshot instance.")
        if snapshot.version != 1:
            raise SerializationError(f"Unsupported snapshot version: {snapshot.version}")
        if not isinstance(snapshot.year, int) or isinstance(snapshot.year, bool) or not (1970 <= snapshot.year <= 9999):
            raise SerializationError(f"Invalid edition year: {snapshot.year}")
        if not isinstance(snapshot.pages, list):
            raise SerializationError("Snapshot pages must be a list.")
