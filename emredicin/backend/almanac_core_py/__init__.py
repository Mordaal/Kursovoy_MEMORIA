"""MEMORİA custom Python core library (``almanac_core_py``).

Provides strict OOP domain models, five Gang-of-Four design patterns,
byte-for-byte ``.almn`` binary and JSON v1 serialization compatible with
the TypeScript ``@folio12/almanac-core`` library, Unicode RegExp text
processing, EN/RU/TR localization, and rotating file logging.
"""

from .errors import (
    AlmanacError,
    AlmanacValidationError,
    BinarySerializationError,
    InvalidBoundsError,
    InvalidColorError,
    JsonSerializationError,
    SerializationError,
)
from .domain.base import AbstractEntity, AbstractPageItem
from .domain.items import (
    ARCHIVAL_SWATCHES,
    HEX_COLOR_PATTERN,
    ChecklistItem,
    ReminderBookmark,
    TextNoteItem,
)
from .domain.models import (
    CODE_TO_PRIORITY,
    MONTHS_METADATA,
    PAGES_PER_BOOK,
    PRIORITY_TO_CODE,
    AlmanacSnapshot,
    BookmarkSnapshot,
    MonthBookModel,
    MonthMetadata,
    PageModel,
    PageSnapshot,
)
from .domain.factory import PageItemFactory
from .patterns.event_bus import EventBus
from .patterns.commands import (
    CommandManager,
    ICommand,
    SetBookmarkCommand,
    ToggleChecklistCommand,
    UpdatePageNoteCommand,
)
from .serialization.base import AbstractSerializer
from .serialization.json_serializer import JsonSerializer
from .serialization.binary_serializer import BinarySerializer
from .regex.processor import (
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
from .i18n.localization import LocalizationService
from .logging.logger import LogEntry, RotatingFileLogger

__version__ = "1.0.0"

__all__ = [
    "__version__",
    "AlmanacError",
    "AlmanacValidationError",
    "InvalidColorError",
    "InvalidBoundsError",
    "SerializationError",
    "BinarySerializationError",
    "JsonSerializationError",
    "AbstractEntity",
    "AbstractPageItem",
    "ARCHIVAL_SWATCHES",
    "HEX_COLOR_PATTERN",
    "TextNoteItem",
    "ReminderBookmark",
    "ChecklistItem",
    "MONTHS_METADATA",
    "MonthMetadata",
    "PAGES_PER_BOOK",
    "PRIORITY_TO_CODE",
    "CODE_TO_PRIORITY",
    "BookmarkSnapshot",
    "PageSnapshot",
    "AlmanacSnapshot",
    "PageModel",
    "MonthBookModel",
    "PageItemFactory",
    "EventBus",
    "ICommand",
    "CommandManager",
    "UpdatePageNoteCommand",
    "SetBookmarkCommand",
    "ToggleChecklistCommand",
    "AbstractSerializer",
    "JsonSerializer",
    "BinarySerializer",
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
    "LocalizationService",
    "LogEntry",
    "RotatingFileLogger",
]
