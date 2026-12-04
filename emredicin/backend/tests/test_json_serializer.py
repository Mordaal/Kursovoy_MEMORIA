"""Unit tests for schema-validated JSON v1 serialization in ``almanac_core_py``."""

from __future__ import annotations

import json

import pytest

from almanac_core_py import (
    AlmanacSnapshot,
    BookmarkSnapshot,
    JsonSerializationError,
    JsonSerializer,
    PageSnapshot,
)


class TestJsonSerializer:
    """Verifies JSON v1 round-trip fidelity and strict schema validation."""

    def test_round_trip_camel_case_wire_contract(self) -> None:
        serializer = JsonSerializer()
        snapshot = AlmanacSnapshot(
            version=1,
            year=2026,
            exported_at=1767225600000.0,
            pages=[
                PageSnapshot(
                    month_index=5,
                    page_number=15,
                    title="June Solstice",
                    body="[ ] Review #archive @18:45 !med",
                    priority="med",
                    updated_at=1781481600000.0,
                    bookmark=BookmarkSnapshot(
                        color_hex="#B87D24",
                        label="Ochre",
                        reminder_hour=18,
                        reminder_minute=45,
                        armed=True,
                    ),
                )
            ],
        )

        raw = serializer.serialize(snapshot)
        parsed_raw = json.loads(raw)
        assert parsed_raw["version"] == 1
        assert parsed_raw["pages"][0]["monthIndex"] == 5
        assert parsed_raw["pages"][0]["bookmark"]["colorHex"] == "#B87D24"

        restored = serializer.deserialize(raw)
        assert restored.year == 2026
        assert len(restored.pages) == 1
        assert restored.pages[0].title == "June Solstice"
        assert restored.pages[0].bookmark is not None
        assert restored.pages[0].bookmark.color_hex == "#B87D24"

    def test_rejects_malformed_json_and_invalid_fields(self) -> None:
        serializer = JsonSerializer()

        with pytest.raises(JsonSerializationError):
            serializer.deserialize("{broken json")

        with pytest.raises(JsonSerializationError, match="version"):
            serializer.deserialize(json.dumps({"version": 99, "year": 2026, "pages": []}))

        with pytest.raises(JsonSerializationError, match="monthIndex"):
            serializer.deserialize(
                json.dumps({"version": 1, "year": 2026, "pages": [{"monthIndex": 12, "pageNumber": 1}]})
            )

        with pytest.raises(JsonSerializationError, match="pageNumber"):
            serializer.deserialize(
                json.dumps({"version": 1, "year": 2026, "pages": [{"monthIndex": 0, "pageNumber": 31}]})
            )

        with pytest.raises(JsonSerializationError, match="colorHex"):
            serializer.deserialize(
                json.dumps(
                    {
                        "version": 1,
                        "year": 2026,
                        "pages": [
                            {
                                "monthIndex": 0,
                                "pageNumber": 1,
                                "bookmark": {"colorHex": "not-a-color"},
                            }
                        ],
                    }
                )
            )
