"""Unicode RegExp text processor and Strategy pattern search engine."""

from .processor import (
    BookmarkColorSearchStrategy,
    ISearchStrategy,
    ParsedChecklistMatch,
    ParsedNoteMetadata,
    ParsedTimeMatch,
    RegexSearchStrategy,
    SearchMatch,
    SearchOutput,
    TagSearchStrategy,
    TextProcessor,
    create_search_strategy,
)

__all__ = [
    "ParsedTimeMatch",
    "ParsedChecklistMatch",
    "ParsedNoteMetadata",
    "TextProcessor",
    "SearchMatch",
    "SearchOutput",
    "ISearchStrategy",
    "RegexSearchStrategy",
    "TagSearchStrategy",
    "BookmarkColorSearchStrategy",
    "create_search_strategy",
]
