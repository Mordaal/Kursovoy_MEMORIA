"""Aggregate domain models: ``PageModel`` (1..30), ``MonthBookModel`` (0..11), and ``AlmanacSnapshot``."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Final, Literal

from ..errors import InvalidBoundsError
from ..regex.processor import TextProcessor
from .base import AbstractEntity, AbstractPageItem, now_epoch_ms
from .items import ChecklistItem, ReminderBookmark, TextNoteItem

PriorityLevel = Literal["none", "low", "med", "high"]
QuarterId = Literal["Q1", "Q2", "Q3", "Q4"]

PAGES_PER_BOOK: Final[int] = 30

PRIORITY_TO_CODE: Final[dict[PriorityLevel, int]] = {
    "none": 0,
    "low": 1,
    "med": 2,
    "high": 3,
}

CODE_TO_PRIORITY: Final[dict[int, PriorityLevel]] = {
    0: "none",
    1: "low",
    2: "med",
    3: "high",
}


@dataclass(frozen=True)
class MonthMetadata:
    """Static archival metadata for one of the 12 monthly volumes."""

    index: int
    id: str
    quarter: QuarterId
    roman: str
    accent_ink: str
    names: dict[str, str]


MONTHS_METADATA: Final[tuple[MonthMetadata, ...]] = (
    MonthMetadata(0, "jan", "Q1", "I", "#3B4D6B", {"en": "January", "ru": "Январь", "tr": "Ocak"}),
    MonthMetadata(1, "feb", "Q1", "II", "#1F3FB0", {"en": "February", "ru": "Февраль", "tr": "Şubat"}),
    MonthMetadata(2, "mar", "Q1", "III", "#2B5B44", {"en": "March", "ru": "Март", "tr": "Mart"}),
    MonthMetadata(3, "apr", "Q2", "IV", "#25523D", {"en": "April", "ru": "Апрель", "tr": "Nisan"}),
    MonthMetadata(4, "may", "Q2", "V", "#B87D24", {"en": "May", "ru": "Май", "tr": "Mayıs"}),
    MonthMetadata(5, "jun", "Q2", "VI", "#C83E2B", {"en": "June", "ru": "Июнь", "tr": "Haziran"}),
    MonthMetadata(6, "jul", "Q3", "VII", "#C58B2A", {"en": "July", "ru": "Июль", "tr": "Temmuz"}),
    MonthMetadata(7, "aug", "Q3", "VIII", "#A44226", {"en": "August", "ru": "Август", "tr": "Ağustos"}),
    MonthMetadata(8, "sep", "Q3", "IX", "#6B3A6B", {"en": "September", "ru": "Сентябрь", "tr": "Eylül"}),
    MonthMetadata(9, "oct", "Q4", "X", "#C83E2B", {"en": "October", "ru": "Октябрь", "tr": "Ekim"}),
    MonthMetadata(10, "nov", "Q4", "XI", "#3B4D6B", {"en": "November", "ru": "Ноябрь", "tr": "Kasım"}),
    MonthMetadata(11, "dec", "Q4", "XII", "#1F3FB0", {"en": "December", "ru": "Декабрь", "tr": "Aralık"}),
)


@dataclass(slots=True)
class BookmarkSnapshot:
    """Wire-compatible immutable transfer representation of a page bookmark."""

    color_hex: str
    label: str = ""
    reminder_hour: int | None = None
    reminder_minute: int | None = None
    armed: bool = False

    def to_wire_dict(self) -> dict[str, Any]:
        """Serializes to camelCase dict matching the TypeScript frontend contract."""
        return {
            "colorHex": self.color_hex,
            "label": self.label,
            "reminderHour": self.reminder_hour,
            "reminderMinute": self.reminder_minute,
            "armed": self.armed,
        }


@dataclass(slots=True)
class PageSnapshot:
    """Wire-compatible transfer representation of a single non-empty Almanac page."""

    month_index: int
    page_number: int
    title: str = ""
    body: str = ""
    priority: PriorityLevel = "none"
    updated_at: float = field(default_factory=now_epoch_ms)
    bookmark: BookmarkSnapshot | None = None

    def to_wire_dict(self) -> dict[str, Any]:
        """Serializes to camelCase dict matching the TypeScript frontend contract."""
        return {
            "monthIndex": self.month_index,
            "pageNumber": self.page_number,
            "title": self.title,
            "body": self.body,
            "priority": self.priority,
            "updatedAt": self.updated_at,
            "bookmark": self.bookmark.to_wire_dict() if self.bookmark else None,
        }


@dataclass(slots=True)
class AlmanacSnapshot:
    """Complete annual Almanac archive snapshot (version 1)."""

    year: int
    pages: list[PageSnapshot] = field(default_factory=list)
    version: int = 1
    exported_at: float = field(default_factory=now_epoch_ms)

    def to_wire_dict(self) -> dict[str, Any]:
        """Serializes to camelCase JSON v1 dict compatible with TypeScript ``JsonSerializer``."""
        return {
            "version": self.version,
            "year": self.year,
            "exportedAt": self.exported_at,
            "pages": [p.to_wire_dict() for p in self.pages],
        }


class PageModel(AbstractEntity):
    """Single page (1..30) inside a ``MonthBookModel``.

    Exposes ``items`` as a heterogeneous ``list[AbstractPageItem]`` supporting
    polymorphic ``validate()``, ``get_summary(locale)``, and ``matches_query(pattern)``.
    """

    def __init__(
        self,
        month_index: int,
        page_number: int,
        snapshot: PageSnapshot | None = None,
    ) -> None:
        if isinstance(month_index, bool) or not isinstance(month_index, int) or not (0 <= month_index <= 11):
            raise InvalidBoundsError("month_index", int(month_index) if isinstance(month_index, int) else -1, 0, 11)
        if isinstance(page_number, bool) or not isinstance(page_number, int) or not (1 <= page_number <= PAGES_PER_BOOK):
            raise InvalidBoundsError(
                "page_number", int(page_number) if isinstance(page_number, int) else -1, 1, PAGES_PER_BOOK
            )

        entity_id = f"m{month_index + 1:02d}-p{page_number:02d}"
        ts = snapshot.updated_at if snapshot else now_epoch_ms()
        super().__init__(entity_id, created_at=ts, updated_at=ts)

        self.__month_index: int = month_index
        self.__page_number: int = page_number
        self.__note: TextNoteItem = TextNoteItem(
            entity_id=f"{entity_id}-note",
            title=snapshot.title if snapshot else "",
            body=snapshot.body if snapshot else "",
            created_at=ts,
            updated_at=ts,
        )
        self.__bookmark: ReminderBookmark | None = (
            ReminderBookmark(
                entity_id=f"{entity_id}-bm",
                color_hex=snapshot.bookmark.color_hex,
                label=snapshot.bookmark.label,
                reminder_hour=snapshot.bookmark.reminder_hour,
                reminder_minute=snapshot.bookmark.reminder_minute,
                armed=snapshot.bookmark.armed,
                created_at=ts,
                updated_at=ts,
            )
            if snapshot and snapshot.bookmark
            else None
        )
        self.__priority: PriorityLevel = snapshot.priority if snapshot else "none"
        self.validate()

    @property
    def month_index(self) -> int:
        return self.__month_index

    @property
    def page_number(self) -> int:
        return self.__page_number

    @property
    def note(self) -> TextNoteItem:
        return self.__note

    @property
    def bookmark(self) -> ReminderBookmark | None:
        return self.__bookmark

    @property
    def priority(self) -> PriorityLevel:
        return self.__priority

    @priority.setter
    def priority(self, value: PriorityLevel) -> None:
        self.__priority = value
        self._touch()

    def set_bookmark(self, bookmark: ReminderBookmark | None) -> None:
        """Attaches a cloned ``ReminderBookmark`` or clears it when ``None``."""
        self.__bookmark = bookmark.clone() if bookmark is not None else None
        self._touch()

    def update_note(self, title: str, body: str) -> None:
        """Updates the note content and recalculates parsed priority."""
        self.__note.update(title, body)
        parsed = TextProcessor.parse(body)
        self.__priority = parsed.highest_priority
        self._touch(self.__note.updated_at)

    def get_checklist_items(self) -> list[ChecklistItem]:
        """Extracts ``ChecklistItem`` instances from the page note body."""
        parsed = TextProcessor.parse(self.__note.body)
        return [
            ChecklistItem(
                entity_id=f"{self.id}-chk-{idx}",
                text=item.text,
                checked=item.checked,
                line_index=item.line_index,
                updated_at=self.updated_at,
            )
            for idx, item in enumerate(parsed.checklists)
        ]

    @property
    def items(self) -> list[AbstractPageItem]:
        """Returns all heterogeneous ``AbstractPageItem`` objects on this page."""
        result: list[AbstractPageItem] = [self.__note]
        if self.__bookmark is not None:
            result.append(self.__bookmark)
        result.extend(self.get_checklist_items())
        return result

    def is_empty(self) -> bool:
        return self.__note.is_empty() and self.__bookmark is None

    def has_content(self) -> bool:
        return not self.__note.is_empty()

    def validate(self) -> None:
        if not (0 <= self.__month_index <= 11):
            raise InvalidBoundsError("month_index", self.__month_index, 0, 11)
        if not (1 <= self.__page_number <= PAGES_PER_BOOK):
            raise InvalidBoundsError("page_number", self.__page_number, 1, PAGES_PER_BOOK)
        for item in self.items:
            item.validate()

    def to_snapshot(self) -> PageSnapshot:
        """Creates a detached ``PageSnapshot`` of this page's state."""
        return PageSnapshot(
            month_index=self.__month_index,
            page_number=self.__page_number,
            title=self.__note.title,
            body=self.__note.body,
            priority=self.__priority,
            updated_at=self.updated_at,
            bookmark=(
                BookmarkSnapshot(
                    color_hex=self.__bookmark.color_hex,
                    label=self.__bookmark.label,
                    reminder_hour=self.__bookmark.reminder_hour,
                    reminder_minute=self.__bookmark.reminder_minute,
                    armed=self.__bookmark.armed,
                )
                if self.__bookmark is not None
                else None
            ),
        )

    def apply_snapshot(self, snapshot: PageSnapshot) -> None:
        """Restores this page from a ``PageSnapshot`` (used by Undo/Redo commands)."""
        self.__note.update(snapshot.title, snapshot.body, timestamp=snapshot.updated_at)
        self.__priority = snapshot.priority
        self.__bookmark = (
            ReminderBookmark(
                entity_id=f"{self.id}-bm",
                color_hex=snapshot.bookmark.color_hex,
                label=snapshot.bookmark.label,
                reminder_hour=snapshot.bookmark.reminder_hour,
                reminder_minute=snapshot.bookmark.reminder_minute,
                armed=snapshot.bookmark.armed,
                updated_at=snapshot.updated_at,
            )
            if snapshot.bookmark is not None
            else None
        )
        self._touch(snapshot.updated_at)

    def clone(self) -> PageModel:
        return PageModel(self.__month_index, self.__page_number, self.to_snapshot())


class MonthBookModel(AbstractEntity):
    """Monthly volume (0..11) encapsulating exactly 30 ``PageModel`` instances."""

    def __init__(
        self,
        month_index: int,
        initial_pages: list[PageSnapshot] | None = None,
    ) -> None:
        if isinstance(month_index, bool) or not isinstance(month_index, int) or not (0 <= month_index <= 11):
            raise InvalidBoundsError("month_index", int(month_index) if isinstance(month_index, int) else -1, 0, 11)
        meta = MONTHS_METADATA[month_index]
        super().__init__(f"book-{meta.id}")
        self.meta: MonthMetadata = meta

        snap_map: dict[int, PageSnapshot] = {}
        if initial_pages:
            for snap in initial_pages:
                if snap.month_index == month_index and 1 <= snap.page_number <= PAGES_PER_BOOK:
                    snap_map[snap.page_number] = snap

        self.__pages: list[PageModel] = [
            PageModel(month_index, p, snap_map.get(p))
            for p in range(1, PAGES_PER_BOOK + 1)
        ]
        self.validate()

    @property
    def month_index(self) -> int:
        return self.meta.index

    @property
    def pages(self) -> tuple[PageModel, ...]:
        """Returns an immutable tuple of all 30 pages."""
        return tuple(self.__pages)

    def get_page(self, page_number: int) -> PageModel:
        """Retrieves page ``1..30``, raising ``InvalidBoundsError`` if out of range."""
        if isinstance(page_number, bool) or not isinstance(page_number, int) or not (1 <= page_number <= PAGES_PER_BOOK):
            raise InvalidBoundsError(
                "page_number", int(page_number) if isinstance(page_number, int) else -1, 1, PAGES_PER_BOOK
            )
        return self.__pages[page_number - 1]

    def get_non_empty_snapshots(self) -> list[PageSnapshot]:
        """Returns snapshots for all pages with notes or bookmarks."""
        return [p.to_snapshot() for p in self.__pages if not p.is_empty()]

    def validate(self) -> None:
        if len(self.__pages) != PAGES_PER_BOOK:
            raise InvalidBoundsError("pages", len(self.__pages), PAGES_PER_BOOK, PAGES_PER_BOOK)
        for page in self.__pages:
            page.validate()

    def clone(self) -> MonthBookModel:
        return MonthBookModel(self.meta.index, self.get_non_empty_snapshots())

    @staticmethod
    def build_year_books(snapshot: AlmanacSnapshot) -> list[MonthBookModel]:
        """Hydrates all 12 ``MonthBookModel`` volumes from an ``AlmanacSnapshot``."""
        by_month: dict[int, list[PageSnapshot]] = {m: [] for m in range(12)}
        for page in snapshot.pages:
            if 0 <= page.month_index <= 11:
                by_month[page.month_index].append(page)
        return [MonthBookModel(m, by_month[m]) for m in range(12)]
