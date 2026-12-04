"""Unit tests for strict OOP pillars and Gang-of-Four design patterns in ``almanac_core_py``."""

from __future__ import annotations

import re

import pytest

from almanac_core_py import (
    AbstractEntity,
    AbstractPageItem,
    AbstractSerializer,
    AlmanacValidationError,
    ChecklistItem,
    CommandManager,
    EventBus,
    ICommand,
    InvalidBoundsError,
    InvalidColorError,
    ISearchStrategy,
    MonthBookModel,
    PageItemFactory,
    PageModel,
    ReminderBookmark,
    SetBookmarkCommand,
    TextNoteItem,
    ToggleChecklistCommand,
    UpdatePageNoteCommand,
)


class TestStrictOOPPillars:
    """Verifies Abstraction, Encapsulation, Inheritance, and Polymorphism."""

    def test_abstract_classes_cannot_be_instantiated(self) -> None:
        with pytest.raises(TypeError):
            AbstractEntity("e1")  # type: ignore[abstract]
        with pytest.raises(TypeError):
            AbstractPageItem("p1")  # type: ignore[abstract]
        with pytest.raises(TypeError):
            AbstractSerializer()  # type: ignore[abstract]
        with pytest.raises(TypeError):
            ICommand()  # type: ignore[abstract]
        with pytest.raises(TypeError):
            ISearchStrategy()  # type: ignore[abstract]

    def test_encapsulation_private_color_and_time_validation(self) -> None:
        bm = ReminderBookmark(
            entity_id="m01-p05-bm",
            color_hex="#c83e2b",
            label="Deadline",
            reminder_hour=9,
            reminder_minute=30,
            armed=True,
        )
        assert bm.color_hex == "#C83E2B"
        assert bm.to_rgb_tuple() == (200, 62, 43)
        assert ReminderBookmark.rgb_to_hex(200, 62, 43) == "#C83E2B"

        with pytest.raises(InvalidColorError):
            bm.color_hex = "crimson"
        with pytest.raises(InvalidColorError):
            bm.color_hex = "#12345"
        with pytest.raises(InvalidBoundsError):
            bm.reminder_hour = 24
        with pytest.raises(InvalidBoundsError):
            bm.reminder_minute = 60

    def test_page_and_month_bounds_enforced(self) -> None:
        with pytest.raises(InvalidBoundsError):
            PageModel(month_index=-1, page_number=1)
        with pytest.raises(InvalidBoundsError):
            PageModel(month_index=12, page_number=1)
        with pytest.raises(InvalidBoundsError):
            PageModel(month_index=0, page_number=0)
        with pytest.raises(InvalidBoundsError):
            PageModel(month_index=0, page_number=31)

        book = MonthBookModel(1)
        assert len(book.pages) == 30
        assert book.get_page(30).page_number == 30
        with pytest.raises(InvalidBoundsError):
            book.get_page(31)

    def test_polymorphic_items_on_page_model(self) -> None:
        page = PageModel(month_index=1, page_number=14)
        page.update_note("Coursework Defense", "[ ] Verify CRC32\n[x] Run pytest #exam !high")
        page.set_bookmark(
            PageItemFactory.create_bookmark(
                page_id=page.id,
                color_hex="#1F3FB0",
                label="Defense Ribbon",
                reminder_hour=10,
                reminder_minute=0,
                armed=True,
            )
        )

        items = page.items
        assert len(items) == 4  # 1 TextNoteItem + 1 ReminderBookmark + 2 ChecklistItems
        assert isinstance(items[0], TextNoteItem)
        assert isinstance(items[1], ReminderBookmark)
        assert all(isinstance(i, ChecklistItem) for i in items[2:])

        pattern = re.compile(r"CRC32|Defense", re.IGNORECASE)
        matched_kinds = [item.kind for item in items if item.matches_query(pattern)]
        assert "note" in matched_kinds
        assert "bookmark" in matched_kinds
        assert "checklist" in matched_kinds
        for item in items:
            item.validate()
            assert isinstance(item.get_summary("en"), str)
            assert isinstance(item.get_summary("ru"), str)
            assert isinstance(item.get_summary("tr"), str)


class TestDesignPatterns:
    """Verifies Factory Method, Observer, and Command patterns."""

    def test_page_item_factory(self) -> None:
        note = PageItemFactory.create("note", entity_id="n1", title="Title", body="Body")
        bm = PageItemFactory.create("bookmark", entity_id="b1", color_hex="#2B5B44", label="Forest")
        chk = PageItemFactory.create("checklist", entity_id="c1", text="Pack slides", checked=True, line_index=0)
        assert isinstance(note, TextNoteItem)
        assert isinstance(bm, ReminderBookmark)
        assert isinstance(chk, ChecklistItem)

        with pytest.raises(AlmanacValidationError):
            PageItemFactory.create("audio", entity_id="x1")

    def test_event_bus_observer_subscribe_publish_unsubscribe(self) -> None:
        bus = EventBus()
        received: list[dict[str, object]] = []
        unsubscribe = bus.subscribe("bookmark:changed", lambda payload: received.append(payload))

        count = bus.publish("bookmark:changed", {"monthIndex": 1, "pageNumber": 14, "colorHex": "#C83E2B"})
        assert count == 1
        assert len(received) == 1
        assert received[0]["colorHex"] == "#C83E2B"

        unsubscribe()
        assert bus.publish("bookmark:changed", {"colorHex": "#1F3FB0"}) == 0
        assert len(received) == 1

    def test_command_manager_undo_redo_and_depth_cap(self) -> None:
        page = PageModel(month_index=0, page_number=1)
        mgr = CommandManager(max_depth=3)

        mgr.execute(UpdatePageNoteCommand(page, "Draft 1", "[ ] Step 1"))
        assert page.note.title == "Draft 1"
        assert mgr.can_undo and not mgr.can_redo

        mgr.execute(ToggleChecklistCommand(page, 0))
        assert "[x] Step 1" in page.note.body

        bm = ReminderBookmark(entity_id="m01-p01-bm", color_hex="#C83E2B", label="Urgent", armed=True)
        mgr.execute(SetBookmarkCommand(page, bm))
        assert page.bookmark is not None and page.bookmark.color_hex == "#C83E2B"

        # 4th command exceeds max_depth=3 -> oldest command evicted
        mgr.execute(UpdatePageNoteCommand(page, "Draft 2", "[x] Step 1\nDone"))
        assert mgr.undo_depth == 3

        assert mgr.undo() is True
        assert page.note.title == "Draft 1"
        assert mgr.can_redo is True

        assert mgr.redo() is True
        assert page.note.title == "Draft 2"
