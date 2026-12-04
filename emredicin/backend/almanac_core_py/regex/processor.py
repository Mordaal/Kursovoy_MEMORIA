"""Unicode RegExp parser (``#tags``, ``@HH:MM``, ``!priority``, ``[ ]/[x]``, safe URLs) & Search Strategies."""

from __future__ import annotations

import re
from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import TYPE_CHECKING, Final, Literal
from urllib.parse import urlparse

if TYPE_CHECKING:
    from ..domain.models import MonthBookModel, PageModel

PriorityLevel = Literal["none", "low", "med", "high"]
SearchStrategyKind = Literal["regex", "tag", "color"]

# Unicode-aware patterns supporting Latin, Cyrillic, and Turkish scripts (excludes #RRGGBB hex codes)
_TAG_PATTERN: Final[re.Pattern[str]] = re.compile(
    r"(?:^|[\s(])(#(?![0-9A-Fa-f]{6}\b)[^\W\d_][\w-]{0,39})", re.UNICODE
)
_TIME_PATTERN: Final[re.Pattern[str]] = re.compile(r"(?:^|[\s(])@([01]\d|2[0-3]):([0-5]\d)\b")
_PRIORITY_PATTERN: Final[re.Pattern[str]] = re.compile(r"(?:^|[\s(])!(high|med|low)\b", re.IGNORECASE)
_CHECKLIST_PATTERN: Final[re.Pattern[str]] = re.compile(r"^(\s*(?:[-*]\s+)?)\[([ xX])\]\s*(.*)$")
_URL_PATTERN: Final[re.Pattern[str]] = re.compile(r"\bhttps?://[^\s<>()\"']+", re.IGNORECASE)

_PRIORITY_RANK: Final[dict[PriorityLevel, int]] = {
    "none": 0,
    "low": 1,
    "med": 2,
    "high": 3,
}

MAX_REGEX_PATTERN_LENGTH: Final[int] = 256


@dataclass(frozen=True, slots=True)
class ParsedTimeMatch:
    """Extracted ``@HH:MM`` time mention."""

    raw: str
    hour: int
    minute: int


@dataclass(frozen=True, slots=True)
class ParsedChecklistMatch:
    """Extracted ``[ ]`` / ``[x]`` checklist line."""

    line_index: int
    checked: bool
    text: str


@dataclass(frozen=True, slots=True)
class ParsedNoteMetadata:
    """Structured metadata parsed from a notebook page via Unicode RegExp."""

    tags: list[str]
    times: list[ParsedTimeMatch]
    priorities: list[PriorityLevel]
    highest_priority: PriorityLevel
    checklists: list[ParsedChecklistMatch]
    urls: list[str]
    word_count: int
    char_count: int


class TextProcessor:
    """Stateless Unicode RegExp analyzer for MEMORİA notebook entries."""

    @staticmethod
    def parse(text: str | None) -> ParsedNoteMetadata:
        """Parses tags, reminder times, priorities, checklists, and safe HTTP(S) URLs."""
        source = text or ""

        tags: list[str] = []
        seen_tags: set[str] = set()
        for match in _TAG_PATTERN.finditer(source):
            tag = match.group(1).lower()
            if tag not in seen_tags:
                seen_tags.add(tag)
                tags.append(tag)

        times: list[ParsedTimeMatch] = []
        seen_times: set[str] = set()
        for match in _TIME_PATTERN.finditer(source):
            raw = f"@{match.group(1)}:{match.group(2)}"
            if raw not in seen_times:
                seen_times.add(raw)
                times.append(ParsedTimeMatch(raw=raw, hour=int(match.group(1)), minute=int(match.group(2))))

        priorities: list[PriorityLevel] = []
        seen_prios: set[PriorityLevel] = set()
        highest: PriorityLevel = "none"
        for match in _PRIORITY_PATTERN.finditer(source):
            lvl: PriorityLevel = match.group(1).lower()  # type: ignore[assignment]
            if lvl not in seen_prios:
                seen_prios.add(lvl)
                priorities.append(lvl)
            if _PRIORITY_RANK[lvl] > _PRIORITY_RANK[highest]:
                highest = lvl

        checklists: list[ParsedChecklistMatch] = []
        for idx, line in enumerate(source.split("\n")):
            m = _CHECKLIST_PATTERN.match(line)
            if m:
                checklists.append(
                    ParsedChecklistMatch(
                        line_index=idx,
                        checked=m.group(2).lower() == "x",
                        text=m.group(3).strip(),
                    )
                )

        urls: list[str] = []
        seen_urls: set[str] = set()
        for match in _URL_PATTERN.finditer(source):
            cleaned = match.group(0).rstrip(".,;:!?")
            if cleaned not in seen_urls and TextProcessor.is_safe_url(cleaned):
                seen_urls.add(cleaned)
                urls.append(cleaned)

        stripped = source.strip()
        word_count = 0 if not stripped else len(stripped.split())

        return ParsedNoteMetadata(
            tags=tags,
            times=times,
            priorities=priorities,
            highest_priority=highest,
            checklists=checklists,
            urls=urls,
            word_count=word_count,
            char_count=len(source),
        )

    @staticmethod
    def toggle_checklist_line(text: str, line_index: int) -> str:
        """Toggles ``[ ]`` <-> ``[x]`` on the given 0-based line index without altering other lines."""
        lines = text.split("\n")
        if line_index < 0 or line_index >= len(lines):
            return text
        m = _CHECKLIST_PATTERN.match(lines[line_index])
        if not m:
            return text
        next_box = " " if m.group(2).lower() == "x" else "x"
        lines[line_index] = f"{m.group(1)}[{next_box}] {m.group(3)}"
        return "\n".join(lines)

    @staticmethod
    def is_safe_url(raw: str) -> bool:
        """Validates that a URL uses strictly ``http`` or ``https`` with a non-empty host."""
        try:
            parsed = urlparse(raw)
            return parsed.scheme in ("http", "https") and bool(parsed.netloc)
        except ValueError:
            return False


@dataclass(frozen=True, slots=True)
class SearchMatch:
    """Single page search hit returned by an ``ISearchStrategy``."""

    month_index: int
    page_number: int
    title: str
    snippet: str
    matched_term: str
    bookmark_color: str | None

    def to_wire_dict(self) -> dict[str, object]:
        """Serializes to camelCase dict matching TypeScript ``SearchMatch``."""
        return {
            "monthIndex": self.month_index,
            "pageNumber": self.page_number,
            "title": self.title,
            "snippet": self.snippet,
            "matchedTerm": self.matched_term,
            "bookmarkColor": self.bookmark_color,
        }


@dataclass(frozen=True, slots=True)
class SearchOutput:
    """Search result envelope carrying matches or a safe syntax error message."""

    matches: list[SearchMatch]
    error: str | None = None


def _build_snippet(text: str, match_index: int, match_len: int) -> str:
    clean = re.sub(r"\s+", " ", text)
    if len(clean) <= 120:
        return clean
    start = max(0, match_index - 38)
    end = min(len(clean), match_index + match_len + 62)
    prefix = "..." if start > 0 else ""
    suffix = "..." if end < len(clean) else ""
    return f"{prefix}{clean[start:end]}{suffix}"


class ISearchStrategy(ABC):
    """Strategy interface for searching across all 12 monthly books (360 pages)."""

    @property
    @abstractmethod
    def kind(self) -> SearchStrategyKind:
        """Discriminator key (``regex``, ``tag``, or ``color``)."""

    @abstractmethod
    def execute(
        self,
        books: list[MonthBookModel],
        pattern: str,
        flags: str = "iu",
    ) -> SearchOutput:
        """Executes the search query across all provided monthly books."""


class RegexSearchStrategy(ISearchStrategy):
    """Safe Unicode regular expression search dispatching polymorphically over ``PageModel.items``."""

    @property
    def kind(self) -> SearchStrategyKind:
        return "regex"

    def execute(
        self,
        books: list[MonthBookModel],
        pattern: str,
        flags: str = "iu",
    ) -> SearchOutput:
        trimmed = pattern.strip()
        if not trimmed:
            return SearchOutput(matches=[], error=None)
        if len(trimmed) > MAX_REGEX_PATTERN_LENGTH:
            return SearchOutput(
                matches=[],
                error=f"Regular expression exceeds maximum length of {MAX_REGEX_PATTERN_LENGTH} characters.",
            )

        re_flags = re.UNICODE
        if "i" in flags:
            re_flags |= re.IGNORECASE
        if "m" in flags:
            re_flags |= re.MULTILINE

        try:
            compiled = re.compile(trimmed, re_flags)
        except re.error as exc:
            return SearchOutput(matches=[], error=str(exc))

        matches: list[SearchMatch] = []
        for book in books:
            for page in book.pages:
                hit = self._match_page(page, compiled)
                if hit is not None:
                    matches.append(hit)
        return SearchOutput(matches=matches, error=None)

    def _match_page(self, page: PageModel, compiled: re.Pattern[str]) -> SearchMatch | None:
        if not any(item.matches_query(compiled) for item in page.items):
            return None

        parts = [page.note.title, page.note.body]
        if page.bookmark is not None:
            parts.append(f"{page.bookmark.label} {page.bookmark.color_hex}")
        combined = " — ".join(p for p in parts if p)
        found = compiled.search(combined)
        term = found.group(0) if found else ""
        idx = found.start() if found else 0

        return SearchMatch(
            month_index=page.month_index,
            page_number=page.page_number,
            title=page.note.title.strip() or (page.bookmark.label if page.bookmark else ""),
            snippet=_build_snippet(combined, idx, len(term)),
            matched_term=term,
            bookmark_color=page.bookmark.color_hex if page.bookmark else None,
        )


class TagSearchStrategy(ISearchStrategy):
    """Searches pages by extracted ``#tag`` tokens."""

    @property
    def kind(self) -> SearchStrategyKind:
        return "tag"

    def execute(
        self,
        books: list[MonthBookModel],
        pattern: str,
        flags: str = "iu",  # noqa: ARG002
    ) -> SearchOutput:
        raw = pattern.strip().lower()
        if not raw:
            return SearchOutput(matches=[], error=None)
        needle = raw if raw.startswith("#") else f"#{raw}"

        matches: list[SearchMatch] = []
        for book in books:
            for page in book.pages:
                if page.is_empty():
                    continue
                parsed = TextProcessor.parse(f"{page.note.title}\n{page.note.body}")
                found_tag = next((t for t in parsed.tags if needle in t), None)
                if found_tag is not None:
                    text = page.note.body or page.note.title
                    idx = max(0, text.lower().find(found_tag))
                    matches.append(
                        SearchMatch(
                            month_index=page.month_index,
                            page_number=page.page_number,
                            title=page.note.title.strip() or found_tag,
                            snippet=_build_snippet(text, idx, len(found_tag)),
                            matched_term=found_tag,
                            bookmark_color=page.bookmark.color_hex if page.bookmark else None,
                        )
                    )
        return SearchOutput(matches=matches, error=None)


class BookmarkColorSearchStrategy(ISearchStrategy):
    """Searches bookmarked pages by custom HEX color or bookmark label."""

    @property
    def kind(self) -> SearchStrategyKind:
        return "color"

    def execute(
        self,
        books: list[MonthBookModel],
        pattern: str,
        flags: str = "iu",  # noqa: ARG002
    ) -> SearchOutput:
        needle = pattern.strip().upper()
        matches: list[SearchMatch] = []
        for book in books:
            for page in book.pages:
                bm = page.bookmark
                if bm is None:
                    continue
                if not needle or needle in bm.color_hex or needle in bm.label.upper():
                    matches.append(
                        SearchMatch(
                            month_index=page.month_index,
                            page_number=page.page_number,
                            title=page.note.title.strip() or bm.label or bm.color_hex,
                            snippet=(page.note.body.strip()[:120] or bm.get_summary("en")),
                            matched_term=bm.color_hex,
                            bookmark_color=bm.color_hex,
                        )
                    )
        return SearchOutput(matches=matches, error=None)


def create_search_strategy(kind: str) -> ISearchStrategy:
    """Factory helper resolving a search strategy by discriminator name."""
    if kind == "tag":
        return TagSearchStrategy()
    if kind == "color":
        return BookmarkColorSearchStrategy()
    return RegexSearchStrategy()
