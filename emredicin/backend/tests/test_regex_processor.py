"""Unit tests for Unicode RegExp text processing and polymorphic search strategies."""

from __future__ import annotations

from almanac_core_py import (
    AlmanacSnapshot,
    BookmarkColorSearchStrategy,
    BookmarkSnapshot,
    MonthBookModel,
    PageSnapshot,
    RegexSearchStrategy,
    TagSearchStrategy,
    TextProcessor,
)


class TestTextProcessor:
    """Verifies Unicode #tags, @HH:MM, !priority, checklists, and safe URL filtering."""

    def test_parse_multilingual_metadata_and_exclude_hex_colors(self) -> None:
        body = (
            "Color code #1F3FB0 should not be a tag.\n"
            "Tags: #archive #защита #öğrenci @08:30 @23:59 !low !high\n"
            "[ ] Prepare slides\n"
            "[x] Verify https://example.org/docs and reject javascript:alert(1)"
        )
        parsed = TextProcessor.parse(body)
        assert parsed.tags == ["#archive", "#защита", "#öğrenci"]
        assert [(t.hour, t.minute) for t in parsed.times] == [(8, 30), (23, 59)]
        assert parsed.priorities == ["low", "high"]
        assert parsed.highest_priority == "high"
        assert len(parsed.checklists) == 2
        assert parsed.checklists[0].checked is False
        assert parsed.checklists[1].checked is True
        assert parsed.urls == ["https://example.org/docs"]
        assert TextProcessor.is_safe_url("https://example.org") is True
        assert TextProcessor.is_safe_url("javascript:alert(1)") is False

    def test_toggle_checklist_line_preserves_other_lines(self) -> None:
        original = "Header\n[ ] First item\n[x] Second item"
        toggled = TextProcessor.toggle_checklist_line(original, 1)
        assert toggled == "Header\n[x] First item\n[x] Second item"
        toggled_back = TextProcessor.toggle_checklist_line(toggled, 1)
        assert toggled_back == original


class TestSearchStrategies:
    """Verifies RegexSearchStrategy, TagSearchStrategy, and BookmarkColorSearchStrategy."""

    def _build_books(self) -> list[MonthBookModel]:
        snapshot = AlmanacSnapshot(
            year=2026,
            pages=[
                PageSnapshot(
                    month_index=1,
                    page_number=14,
                    title="Защита проекта",
                    body="Подготовить диаграммы #курсовая @11:00 !high",
                    priority="high",
                    bookmark=BookmarkSnapshot(color_hex="#1F3FB0", label="Cobalt", armed=True),
                ),
                PageSnapshot(
                    month_index=4,
                    page_number=20,
                    title="Studio Review",
                    body="Turkish edition #öğrenci check",
                    priority="med",
                    bookmark=BookmarkSnapshot(color_hex="#C83E2B", label="Vermilion", armed=False),
                ),
            ],
        )
        return MonthBookModel.build_year_books(snapshot)

    def test_regex_search_valid_and_invalid_pattern_safe(self) -> None:
        books = self._build_books()
        strategy = RegexSearchStrategy()

        ok = strategy.execute(books, r"диаграмм\w+", flags="iu")
        assert ok.error is None
        assert len(ok.matches) == 1
        assert ok.matches[0].month_index == 1
        assert ok.matches[0].page_number == 14

        invalid = strategy.execute(books, r"[unclosed(group")
        assert invalid.error is not None
        assert invalid.matches == []

    def test_tag_and_color_search_strategies(self) -> None:
        books = self._build_books()

        tag_res = TagSearchStrategy().execute(books, "öğrenci")
        assert len(tag_res.matches) == 1
        assert tag_res.matches[0].month_index == 4

        color_res = BookmarkColorSearchStrategy().execute(books, "#1F3FB0")
        assert len(color_res.matches) == 1
        assert color_res.matches[0].bookmark_color == "#1F3FB0"
