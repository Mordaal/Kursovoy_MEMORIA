"""Concrete polymorphic page items: ``TextNoteItem``, ``ReminderBookmark``, and ``ChecklistItem``."""

from __future__ import annotations

import re
from typing import Final

from ..errors import AlmanacValidationError, InvalidBoundsError, InvalidColorError
from .base import AbstractPageItem, PageItemKind

HEX_COLOR_PATTERN: Final[re.Pattern[str]] = re.compile(r"^#[0-9A-Fa-f]{6}$")

ARCHIVAL_SWATCHES: Final[tuple[tuple[str, str], ...]] = (
    ("Cobalt", "#1F3FB0"),
    ("Vermilion", "#C83E2B"),
    ("Forest", "#2B5B44"),
    ("Ochre", "#C58B2A"),
    ("Plum", "#6B3A6B"),
    ("Ink", "#141414"),
)


class TextNoteItem(AbstractPageItem):
    """Concrete page note item inheriting from ``AbstractPageItem``."""

    def __init__(
        self,
        entity_id: str,
        title: str = "",
        body: str = "",
        created_at: float | None = None,
        updated_at: float | None = None,
    ) -> None:
        super().__init__(entity_id, created_at=created_at, updated_at=updated_at)
        self.__title: str = title or ""
        self.__body: str = body or ""
        self.validate()

    @property
    def kind(self) -> PageItemKind:
        return "note"

    @property
    def title(self) -> str:
        """Returns the page note title."""
        return self.__title

    @title.setter
    def title(self, value: str) -> None:
        if not isinstance(value, str):
            raise AlmanacValidationError("Note title must be a string.")
        if len(value) > 240:
            raise AlmanacValidationError("Note title exceeds maximum length of 240 characters.")
        self.__title = value
        self._touch()

    @property
    def body(self) -> str:
        """Returns the page note body text."""
        return self.__body

    @body.setter
    def body(self, value: str) -> None:
        if not isinstance(value, str):
            raise AlmanacValidationError("Note body must be a string.")
        if len(value) > 65535:
            raise AlmanacValidationError("Note body exceeds maximum length of 65535 characters.")
        self.__body = value
        self._touch()

    def update(self, title: str, body: str, timestamp: float | None = None) -> None:
        """Atomically updates both title and body after validating bounds."""
        if len(title) > 240:
            raise AlmanacValidationError("Note title exceeds maximum length of 240 characters.")
        if len(body) > 65535:
            raise AlmanacValidationError("Note body exceeds maximum length of 65535 characters.")
        self.__title = title
        self.__body = body
        self._touch(timestamp)

    def validate(self) -> None:
        if len(self.__title) > 240:
            raise AlmanacValidationError("Note title exceeds maximum length of 240 characters.")
        if len(self.__body) > 65535:
            raise AlmanacValidationError("Note body exceeds maximum length of 65535 characters.")

    def is_empty(self) -> bool:
        return not self.__title.strip() and not self.__body.strip()

    def get_summary(self, locale: str = "en") -> str:
        clean_title = self.__title.strip()
        if clean_title:
            return f"{clean_title[:61]}..." if len(clean_title) > 64 else clean_title
        clean_body = re.sub(r"\s+", " ", self.__body).strip()
        if clean_body:
            return f"{clean_body[:61]}..." if len(clean_body) > 64 else clean_body
        if locale.startswith("ru"):
            return "Пустая страница"
        if locale.startswith("tr"):
            return "Boş sayfa"
        return "Untitled page"

    def matches_query(self, pattern: re.Pattern[str]) -> bool:
        return bool(pattern.search(self.__title) or pattern.search(self.__body))

    def clone(self) -> TextNoteItem:
        return TextNoteItem(
            entity_id=self.id,
            title=self.__title,
            body=self.__body,
            created_at=self.created_at,
            updated_at=self.updated_at,
        )


class ReminderBookmark(AbstractPageItem):
    """Physical colored bookmark with optional real-time reminder alarm.

    Strictly encapsulates ``__color_hex``, ``__reminder_hour``, and ``__reminder_minute``
    behind validated properties.
    """

    def __init__(
        self,
        entity_id: str,
        color_hex: str,
        label: str = "",
        reminder_hour: int | None = None,
        reminder_minute: int | None = None,
        armed: bool = False,
        created_at: float | None = None,
        updated_at: float | None = None,
    ) -> None:
        super().__init__(entity_id, created_at=created_at, updated_at=updated_at)
        self.__color_hex: str = "#1F3FB0"
        self.__label: str = (label or "").strip()
        self.__reminder_hour: int | None = reminder_hour
        self.__reminder_minute: int | None = reminder_minute
        self.__armed: bool = bool(armed)
        self.color_hex = color_hex
        self.validate()

    @property
    def kind(self) -> PageItemKind:
        return "bookmark"

    @property
    def color_hex(self) -> str:
        """Returns the normalized uppercase ``#RRGGBB`` bookmark color."""
        return self.__color_hex

    @color_hex.setter
    def color_hex(self, value: str) -> None:
        normalized = value.strip().upper() if isinstance(value, str) else ""
        if not HEX_COLOR_PATTERN.match(normalized):
            raise InvalidColorError(str(value))
        self.__color_hex = normalized
        self._touch()

    @property
    def label(self) -> str:
        """Returns the short bookmark label."""
        return self.__label

    @label.setter
    def label(self, value: str) -> None:
        trimmed = value.strip()
        if len(trimmed) > 80:
            raise AlmanacValidationError("Bookmark label exceeds maximum length of 80 characters.")
        self.__label = trimmed
        self._touch()

    @property
    def reminder_hour(self) -> int | None:
        """Returns the scheduled reminder hour (0..23) or ``None``."""
        return self.__reminder_hour

    @reminder_hour.setter
    def reminder_hour(self, value: int | None) -> None:
        if value is not None:
            if isinstance(value, bool) or not isinstance(value, int) or not (0 <= value <= 23):
                raise InvalidBoundsError("reminder_hour", int(value) if isinstance(value, int) else -1, 0, 23)
        self.__reminder_hour = value
        self._touch()

    @property
    def reminder_minute(self) -> int | None:
        """Returns the scheduled reminder minute (0..59) or ``None``."""
        return self.__reminder_minute

    @reminder_minute.setter
    def reminder_minute(self, value: int | None) -> None:
        if value is not None:
            if isinstance(value, bool) or not isinstance(value, int) or not (0 <= value <= 59):
                raise InvalidBoundsError("reminder_minute", int(value) if isinstance(value, int) else -1, 0, 59)
        self.__reminder_minute = value
        self._touch()

    @property
    def armed(self) -> bool:
        """Returns whether the reminder alarm is armed."""
        return self.__armed

    @armed.setter
    def armed(self, value: bool) -> None:
        self.__armed = bool(value)
        self._touch()

    def set_reminder_time(self, hour: int | None, minute: int | None) -> None:
        """Sets or clears both reminder hour and minute atomically."""
        if hour is None or minute is None:
            self.__reminder_hour = None
            self.__reminder_minute = None
            self._touch()
            return
        if isinstance(hour, bool) or not isinstance(hour, int) or not (0 <= hour <= 23):
            raise InvalidBoundsError("reminder_hour", int(hour) if isinstance(hour, int) else -1, 0, 23)
        if isinstance(minute, bool) or not isinstance(minute, int) or not (0 <= minute <= 59):
            raise InvalidBoundsError("reminder_minute", int(minute) if isinstance(minute, int) else -1, 0, 59)
        self.__reminder_hour = hour
        self.__reminder_minute = minute
        self._touch()

    def get_formatted_time(self) -> str | None:
        """Formats the reminder time as ``HH:MM``, or ``None`` when unset."""
        if self.__reminder_hour is None or self.__reminder_minute is None:
            return None
        return f"{self.__reminder_hour:02d}:{self.__reminder_minute:02d}"

    def to_rgb_tuple(self) -> tuple[int, int, int]:
        """Converts ``#RRGGBB`` to an ``(r, g, b)`` integer tuple (0..255)."""
        raw = self.__color_hex[1:]
        return int(raw[0:2], 16), int(raw[2:4], 16), int(raw[4:6], 16)

    @staticmethod
    def rgb_to_hex(r: int, g: int, b: int) -> str:
        """Converts RGB channel integers to normalized uppercase ``#RRGGBB``."""
        clamp = lambda n: max(0, min(255, int(n)))
        return f"#{clamp(r):02X}{clamp(g):02X}{clamp(b):02X}"

    def validate(self) -> None:
        if not HEX_COLOR_PATTERN.match(self.__color_hex):
            raise InvalidColorError(self.__color_hex)
        if len(self.__label) > 80:
            raise AlmanacValidationError("Bookmark label exceeds maximum length of 80 characters.")
        if self.__reminder_hour is not None:
            if (
                isinstance(self.__reminder_hour, bool)
                or not isinstance(self.__reminder_hour, int)
                or not (0 <= self.__reminder_hour <= 23)
            ):
                raise InvalidBoundsError("reminder_hour", int(self.__reminder_hour), 0, 23)
        if self.__reminder_minute is not None:
            if (
                isinstance(self.__reminder_minute, bool)
                or not isinstance(self.__reminder_minute, int)
                or not (0 <= self.__reminder_minute <= 59)
            ):
                raise InvalidBoundsError("reminder_minute", int(self.__reminder_minute), 0, 59)

    def is_empty(self) -> bool:
        return False

    def get_summary(self, locale: str = "en") -> str:
        default_label = (
            "Закладка" if locale.startswith("ru") else "Ayraç" if locale.startswith("tr") else "Bookmark"
        )
        base = self.__label or default_label
        formatted = self.get_formatted_time()
        return f"{base} · {formatted}" if formatted else base

    def matches_query(self, pattern: re.Pattern[str]) -> bool:
        if pattern.search(self.__label) or pattern.search(self.__color_hex):
            return True
        formatted = self.get_formatted_time()
        return bool(formatted and pattern.search(formatted))

    def clone(self) -> ReminderBookmark:
        return ReminderBookmark(
            entity_id=self.id,
            color_hex=self.__color_hex,
            label=self.__label,
            reminder_hour=self.__reminder_hour,
            reminder_minute=self.__reminder_minute,
            armed=self.__armed,
            created_at=self.created_at,
            updated_at=self.updated_at,
        )


class ChecklistItem(AbstractPageItem):
    """Parsed inline checklist task (``[ ]`` / ``[x]``) inheriting from ``AbstractPageItem``."""

    def __init__(
        self,
        entity_id: str,
        text: str,
        checked: bool,
        line_index: int,
        created_at: float | None = None,
        updated_at: float | None = None,
    ) -> None:
        super().__init__(entity_id, created_at=created_at, updated_at=updated_at)
        self.__text: str = text.strip()
        self.__checked: bool = bool(checked)
        self.__line_index: int = line_index
        self.validate()

    @property
    def kind(self) -> PageItemKind:
        return "checklist"

    @property
    def text(self) -> str:
        """Returns the checklist item description."""
        return self.__text

    @property
    def checked(self) -> bool:
        """Returns whether the checklist item is completed."""
        return self.__checked

    @property
    def line_index(self) -> int:
        """Returns the 0-based line number inside the note body."""
        return self.__line_index

    def toggle(self) -> None:
        """Toggles the completion state."""
        self.__checked = not self.__checked
        self._touch()

    def validate(self) -> None:
        if isinstance(self.__line_index, bool) or not isinstance(self.__line_index, int) or self.__line_index < 0:
            raise AlmanacValidationError(f"Invalid checklist line_index: {self.__line_index}")

    def is_empty(self) -> bool:
        return not self.__text

    def get_summary(self, locale: str = "en") -> str:  # noqa: ARG002
        box = "[x]" if self.__checked else "[ ]"
        return f"{box} {self.__text}"

    def matches_query(self, pattern: re.Pattern[str]) -> bool:
        return bool(pattern.search(self.__text))

    def clone(self) -> ChecklistItem:
        return ChecklistItem(
            entity_id=self.id,
            text=self.__text,
            checked=self.__checked,
            line_index=self.__line_index,
            created_at=self.created_at,
            updated_at=self.updated_at,
        )
