"""Abstract base classes enforcing Abstraction and Encapsulation in ``almanac_core_py``."""

from __future__ import annotations

import math
import re
import time
from abc import ABC, abstractmethod
from typing import Literal

from ..errors import AlmanacValidationError

PageItemKind = Literal["note", "bookmark", "checklist"]


def now_epoch_ms() -> float:
    """Returns current UTC epoch timestamp in milliseconds."""
    return float(int(time.time() * 1000))


class AbstractEntity(ABC):
    """Abstract base entity encapsulating identity and audit timestamps.

    Attributes:
        id: Immutable non-empty string identifier.
        created_at: Epoch timestamp in milliseconds when entity was created.
        updated_at: Epoch timestamp in milliseconds of the last mutation.
    """

    def __init__(
        self,
        entity_id: str,
        created_at: float | None = None,
        updated_at: float | None = None,
    ) -> None:
        if not isinstance(entity_id, str) or not entity_id.strip():
            raise AlmanacValidationError("Entity ID must be a non-empty string.")
        now = now_epoch_ms()
        self.__id: str = entity_id.strip()
        self.__created_at: float = (
            float(created_at)
            if created_at is not None and math.isfinite(created_at)
            else now
        )
        self.__updated_at: float = (
            float(updated_at)
            if updated_at is not None and math.isfinite(updated_at)
            else self.__created_at
        )

    @property
    def id(self) -> str:
        """Returns the immutable entity identifier."""
        return self.__id

    @property
    def created_at(self) -> float:
        """Returns creation epoch timestamp in milliseconds."""
        return self.__created_at

    @property
    def updated_at(self) -> float:
        """Returns last modification epoch timestamp in milliseconds."""
        return self.__updated_at

    def _touch(self, timestamp: float | None = None) -> None:
        """Updates the private ``__updated_at`` timestamp."""
        if timestamp is not None and math.isfinite(timestamp):
            self.__updated_at = float(timestamp)
        else:
            self.__updated_at = now_epoch_ms()

    @abstractmethod
    def validate(self) -> None:
        """Validates all domain invariants, raising ``AlmanacValidationError`` on failure."""

    @abstractmethod
    def clone(self) -> AbstractEntity:
        """Returns a deep copy of this entity."""


class AbstractPageItem(AbstractEntity, ABC):
    """Polymorphic abstract base class for all items hosted on an Almanac page."""

    @property
    @abstractmethod
    def kind(self) -> PageItemKind:
        """Returns the discriminator kind (``note``, ``bookmark``, or ``checklist``)."""

    @abstractmethod
    def get_summary(self, locale: str = "en") -> str:
        """Returns a localized concise summary suitable for lists or alerts.

        Args:
            locale: BCP-47 / short locale identifier (``en``, ``ru``, ``tr``).

        Returns:
            Human-readable summary text.
        """

    @abstractmethod
    def matches_query(self, pattern: re.Pattern[str]) -> bool:
        """Tests whether this item matches a compiled regular expression.

        Args:
            pattern: Pre-compiled regular expression pattern.

        Returns:
            ``True`` if any searchable field matches the pattern.
        """

    @abstractmethod
    def is_empty(self) -> bool:
        """Returns ``True`` when the item carries no user-authored content."""
