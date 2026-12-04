"""Schema-validated JSON v1 serializer wire-compatible with TypeScript ``JsonSerializer``."""

from __future__ import annotations

import json
import math
from typing import Any

from ..domain.base import now_epoch_ms
from ..domain.items import HEX_COLOR_PATTERN
from ..domain.models import (
    AlmanacSnapshot,
    BookmarkSnapshot,
    PageSnapshot,
    PriorityLevel,
)
from ..errors import JsonSerializationError
from .base import AbstractSerializer

_VALID_PRIORITIES: frozenset[str] = frozenset({"none", "low", "med", "high"})


class JsonSerializer(AbstractSerializer[str]):
    """Schema-validated JSON v1 serialization strategy."""

    @property
    def format_name(self) -> str:
        return "JSON"

    @property
    def file_extension(self) -> str:
        return ".json"

    @property
    def mime_type(self) -> str:
        return "application/json"

    def _encode(self, snapshot: AlmanacSnapshot) -> str:
        validated_pages = [self._parse_page_dict(p.to_wire_dict(), idx) for idx, p in enumerate(snapshot.pages)]
        normalized = AlmanacSnapshot(
            version=1,
            year=snapshot.year,
            exported_at=snapshot.exported_at or now_epoch_ms(),
            pages=validated_pages,
        )
        return json.dumps(normalized.to_wire_dict(), ensure_ascii=False, indent=2)

    def _decode(self, raw: str) -> AlmanacSnapshot:
        if not isinstance(raw, str) or not raw.strip():
            raise JsonSerializationError("JSON payload is empty.")
        try:
            parsed = json.loads(raw)
        except json.JSONDecodeError as exc:
            raise JsonSerializationError(f"Malformed JSON: {exc.msg}") from exc
        return self.from_dict(parsed)

    def from_dict(self, obj: Any) -> AlmanacSnapshot:
        """Validates a decoded dictionary object into a strict ``AlmanacSnapshot``."""
        if not isinstance(obj, dict):
            raise JsonSerializationError("Root JSON value must be an object.")
        if obj.get("version") != 1:
            raise JsonSerializationError(f'Unsupported JSON schema version: {obj.get("version")}')
        year = obj.get("year")
        if isinstance(year, bool) or not isinstance(year, int) or not (1970 <= year <= 9999):
            raise JsonSerializationError(f"Invalid year field: {year}")

        raw_pages = obj.get("pages")
        if not isinstance(raw_pages, list):
            raise JsonSerializationError('Field "pages" must be a list.')

        exported_raw = obj.get("exportedAt", obj.get("exported_at"))
        exported_at = (
            float(exported_raw)
            if isinstance(exported_raw, (int, float)) and not isinstance(exported_raw, bool) and math.isfinite(exported_raw)
            else now_epoch_ms()
        )

        pages = [self._parse_page_dict(item, idx) for idx, item in enumerate(raw_pages)]
        return AlmanacSnapshot(version=1, year=year, exported_at=exported_at, pages=pages)

    def _parse_page_dict(self, raw: Any, index: int) -> PageSnapshot:
        prefix = f"pages[{index}]"
        if not isinstance(raw, dict):
            raise JsonSerializationError(f"{prefix} must be an object.")

        month_index = raw.get("monthIndex", raw.get("month_index"))
        if isinstance(month_index, bool) or not isinstance(month_index, int) or not (0 <= month_index <= 11):
            raise JsonSerializationError(f"{prefix}.monthIndex must be an integer 0..11.")

        page_number = raw.get("pageNumber", raw.get("page_number"))
        if isinstance(page_number, bool) or not isinstance(page_number, int) or not (1 <= page_number <= 30):
            raise JsonSerializationError(f"{prefix}.pageNumber must be an integer 1..30.")

        title = raw.get("title", "")
        body = raw.get("body", "")
        if not isinstance(title, str) or not isinstance(body, str):
            raise JsonSerializationError(f"{prefix}.title and body must be strings.")

        priority_raw = raw.get("priority", "none")
        if not isinstance(priority_raw, str) or priority_raw not in _VALID_PRIORITIES:
            raise JsonSerializationError(f'{prefix}.priority "{priority_raw}" is invalid.')
        priority: PriorityLevel = priority_raw  # type: ignore[assignment]

        updated_raw = raw.get("updatedAt", raw.get("updated_at"))
        updated_at = (
            float(updated_raw)
            if isinstance(updated_raw, (int, float)) and not isinstance(updated_raw, bool) and math.isfinite(updated_raw)
            else now_epoch_ms()
        )

        bookmark_raw = raw.get("bookmark")
        bookmark: BookmarkSnapshot | None = None
        if bookmark_raw is not None:
            if not isinstance(bookmark_raw, dict):
                raise JsonSerializationError(f"{prefix}.bookmark must be an object or null.")
            color_raw = bookmark_raw.get("colorHex", bookmark_raw.get("color_hex", ""))
            color_hex = color_raw.strip().upper() if isinstance(color_raw, str) else ""
            if not HEX_COLOR_PATTERN.match(color_hex):
                raise JsonSerializationError(f'{prefix}.bookmark.colorHex "{color_raw}" is invalid.')

            hour = bookmark_raw.get("reminderHour", bookmark_raw.get("reminder_hour"))
            minute = bookmark_raw.get("reminderMinute", bookmark_raw.get("reminder_minute"))
            if hour is not None:
                if isinstance(hour, bool) or not isinstance(hour, int) or not (0 <= hour <= 23):
                    raise JsonSerializationError(f"{prefix}.bookmark.reminderHour out of bounds.")
            if minute is not None:
                if isinstance(minute, bool) or not isinstance(minute, int) or not (0 <= minute <= 59):
                    raise JsonSerializationError(f"{prefix}.bookmark.reminderMinute out of bounds.")

            label_raw = bookmark_raw.get("label", "")
            if not isinstance(label_raw, str):
                raise JsonSerializationError(f"{prefix}.bookmark.label must be a string.")

            bookmark = BookmarkSnapshot(
                color_hex=color_hex,
                label=label_raw,
                reminder_hour=hour,
                reminder_minute=minute,
                armed=bool(bookmark_raw.get("armed", False)),
            )

        return PageSnapshot(
            month_index=month_index,
            page_number=page_number,
            title=title,
            body=body,
            priority=priority,
            updated_at=updated_at,
            bookmark=bookmark,
        )
