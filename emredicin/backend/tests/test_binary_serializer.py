"""Unit tests for the byte-exact Big-Endian ``.almn`` binary codec and CRC32 integrity."""

from __future__ import annotations

from pathlib import Path

import pytest

from almanac_core_py import (
    AlmanacSnapshot,
    BinarySerializationError,
    BinarySerializer,
    BookmarkSnapshot,
    PageSnapshot,
    RotatingFileLogger,
)


class TestBinarySerializer:
    """Verifies IEEE 802.3 CRC32, round-trip multilingual fidelity, and bit-flip rejection."""

    def test_crc32_known_ieee_vector(self) -> None:
        assert BinarySerializer.compute_crc32(b"123456789") == 0xCBF43926

    def test_round_trip_multilingual_en_ru_tr_and_custom_rgb(self, tmp_path: Path) -> None:
        RotatingFileLogger.reset_for_tests(tmp_path / "folio12.log")
        serializer = BinarySerializer()

        original = AlmanacSnapshot(
            version=1,
            year=2026,
            exported_at=1767225600000.0,
            pages=[
                PageSnapshot(
                    month_index=0,
                    page_number=1,
                    title="January Ledger",
                    body="[ ] Inspect archival spine #folio12 @09:15 !high",
                    priority="high",
                    updated_at=1767225600123.0,
                    bookmark=BookmarkSnapshot(
                        color_hex="#C83E2B",
                        label="Vermilion Ribbon",
                        reminder_hour=9,
                        reminder_minute=15,
                        armed=True,
                    ),
                ),
                PageSnapshot(
                    month_index=1,
                    page_number=28,
                    title="Февраль — защита курсовой",
                    body="[x] Проверить CRC32 и #тест_кириллица @14:30 !med",
                    priority="med",
                    updated_at=1769558400456.0,
                    bookmark=BookmarkSnapshot(
                        color_hex="#1F3FB0",
                        label="Ультрамарин",
                        reminder_hour=14,
                        reminder_minute=30,
                        armed=True,
                    ),
                ),
                PageSnapshot(
                    month_index=1,
                    page_number=29,
                    title="Şubat — Öğrenci Notu",
                    body="İğne, şapka, güneş #öğrenci !low",
                    priority="low",
                    updated_at=1769644800789.0,
                    bookmark=BookmarkSnapshot(
                        color_hex="#2B5B44",
                        label="Zümrüt",
                        reminder_hour=None,
                        reminder_minute=None,
                        armed=False,
                    ),
                ),
                PageSnapshot(
                    month_index=11,
                    page_number=30,
                    title="Year-End Note Without Bookmark",
                    body="Closing inventory.",
                    priority="none",
                    updated_at=1798675200000.0,
                    bookmark=None,
                ),
            ],
        )

        encoded = serializer.serialize(original)
        assert encoded[:4] == b"ALMN"
        assert encoded[4] == 1

        decoded = serializer.deserialize(encoded)
        assert decoded.version == 1
        assert decoded.year == 2026
        assert len(decoded.pages) == 4

        for expected, actual in zip(original.pages, decoded.pages):
            assert actual.month_index == expected.month_index
            assert actual.page_number == expected.page_number
            assert actual.title == expected.title
            assert actual.body == expected.body
            assert actual.priority == expected.priority
            assert actual.updated_at == expected.updated_at
            assert actual.bookmark == expected.bookmark

    def test_empty_almanac_round_trip(self, tmp_path: Path) -> None:
        RotatingFileLogger.reset_for_tests(tmp_path / "folio12.log")
        serializer = BinarySerializer()
        encoded = serializer.serialize(AlmanacSnapshot(year=2026, pages=[]))
        assert len(encoded) == 15  # 11B header + 4B CRC32 trailer
        decoded = serializer.deserialize(encoded)
        assert decoded.year == 2026
        assert decoded.pages == []

    def test_single_bit_corruption_raises_binary_error_and_logs(self, tmp_path: Path) -> None:
        logger = RotatingFileLogger.reset_for_tests(tmp_path / "folio12.log")
        serializer = BinarySerializer()
        encoded = bytearray(
            serializer.serialize(
                AlmanacSnapshot(
                    year=2026,
                    pages=[PageSnapshot(month_index=2, page_number=10, title="March", body="Integrity test")],
                )
            )
        )
        # Flip exactly 1 bit inside the payload
        encoded[12] ^= 0x01

        with pytest.raises(BinarySerializationError, match="CRC32"):
            serializer.deserialize(bytes(encoded))

        errors = logger.get_entries(level="ERROR")
        assert any("CRC32" in entry.message for entry in errors)

    def test_invalid_magic_and_truncated_payload_rejected(self, tmp_path: Path) -> None:
        RotatingFileLogger.reset_for_tests(tmp_path / "folio12.log")
        serializer = BinarySerializer()

        with pytest.raises(BinarySerializationError):
            serializer.deserialize(b"SHORT")

        bad_header = bytearray(b"NOPE\x01\x07\xEA\x00\x00\x00\x00")
        crc = BinarySerializer.compute_crc32(bad_header)
        bad_header.extend(crc.to_bytes(4, "big"))
        with pytest.raises(BinarySerializationError, match="magic"):
            serializer.deserialize(bytes(bad_header))
