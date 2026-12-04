"""Factory Method pattern for constructing validated ``AbstractPageItem`` instances."""

from __future__ import annotations

from typing import Any

from ..errors import AlmanacValidationError
from .base import AbstractPageItem
from .items import ChecklistItem, ReminderBookmark, TextNoteItem


class PageItemFactory:
    """Factory Method creating polymorphic ``AbstractPageItem`` subclasses."""

    @staticmethod
    def create(kind: str, **kwargs: Any) -> AbstractPageItem:
        """Instantiates and validates a concrete ``AbstractPageItem`` by kind.

        Args:
            kind: Item discriminator (``"note"``, ``"bookmark"``, or ``"checklist"``).
            **kwargs: Constructor keyword arguments for the concrete item class.

        Returns:
            A validated ``AbstractPageItem`` subclass instance.

        Raises:
            AlmanacValidationError: If ``kind`` is unsupported or fields fail validation.
        """
        if kind == "note":
            return TextNoteItem(**kwargs)
        if kind == "bookmark":
            return ReminderBookmark(**kwargs)
        if kind == "checklist":
            return ChecklistItem(**kwargs)
        raise AlmanacValidationError(f'Unsupported page item kind: "{kind}".')

    @staticmethod
    def create_bookmark(
        page_id: str,
        color_hex: str,
        label: str = "",
        reminder_hour: int | None = None,
        reminder_minute: int | None = None,
        armed: bool = False,
    ) -> ReminderBookmark:
        """Convenience factory helper for creating a page-scoped ``ReminderBookmark``."""
        return ReminderBookmark(
            entity_id=f"{page_id}-bm",
            color_hex=color_hex,
            label=label,
            reminder_hour=reminder_hour,
            reminder_minute=reminder_minute,
            armed=armed,
        )
