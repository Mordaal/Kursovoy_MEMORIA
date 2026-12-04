"""Byte-exact Big-Endian ``.almn`` binary codec matching TypeScript ``BinarySerializer`` bit-for-bit.

Wire format (Big-Endian):
    HEADER (11 bytes, ``>4sBHI``):
        - magic: 4s (``b"ALMN"``)
        - version: B (``1``)
        - year: H (uint16)
        - record_count: I (uint32)
    RECORD k (repeated ``record_count`` times, 16-byte fixed head ``>BBBBBBBBd``):
        - month_index: B (0..11)
        - page_number: B (1..30)
        - flags: B (bit0 has_bookmark, bit1 reminder_armed, bits2-3 priority 0..3)
        - bm_r, bm_g, bm_b: BBB (0..255; 0,0,0 when no bookmark)
        - reminder_hour: B (0..23 or 255 unset)
        - reminder_minute: B (0..59 or 255 unset)
        - updated_at: d (IEEE 754 float64 epoch ms)
        - title_len: H + UTF-8 bytes
        - body_len: I + UTF-8 bytes
        - bm_label_len: H + UTF-8 bytes
    TRAILER (4 bytes, ``>I``):
        - crc32: ``zlib.crc32(all_preceding_bytes) & 0xFFFFFFFF``
"""

from __future__ import annotations

import struct
import zlib
from typing import Final

from ..domain.base import now_epoch_ms
from ..domain.items import ReminderBookmark
from ..domain.models import (
    CODE_TO_PRIORITY,
    PRIORITY_TO_CODE,
    AlmanacSnapshot,
    BookmarkSnapshot,
    PageSnapshot,
)
from ..errors import BinarySerializationError
from ..logging.logger import RotatingFileLogger
from .base import AbstractSerializer

MAGIC_BYTES: Final[bytes] = b"ALMN"
PROTOCOL_VERSION: Final[int] = 1
HEADER_STRUCT: Final[struct.Struct] = struct.Struct(">4sBHI")  # 11 bytes
RECORD_HEAD_STRUCT: Final[struct.Struct] = struct.Struct(">BBBBBBBBd")  # 16 bytes
UINT16_STRUCT: Final[struct.Struct] = struct.Struct(">H")
UINT32_STRUCT: Final[struct.Struct] = struct.Struct(">I")
HEADER_SIZE: Final[int] = HEADER_STRUCT.size
TRAILER_SIZE: Final[int] = UINT32_STRUCT.size
MAX_RECORDS: Final[int] = 360


class BinarySerializer(AbstractSerializer[bytes]):
    """Big-Endian ``.almn`` binary serializer with IEEE 802.3 CRC32 verification."""

    @property
    def format_name(self) -> str:
        return "ALMN Binary"

    @property
    def file_extension(self) -> str:
        return ".almn"

    @property
    def mime_type(self) -> str:
        return "application/octet-stream"

    @staticmethod
    def compute_crc32(payload: bytes | bytearray | memoryview) -> int:
        """Computes unsigned IEEE 802.3 CRC32 matching TypeScript ``crc32()`` bit-for-bit."""
        return zlib.crc32(payload) & 0xFFFFFFFF

    def _encode(self, snapshot: AlmanacSnapshot) -> bytes:
        non_empty = [
            p
            for p in snapshot.pages
            if p.title.strip() or p.body.strip() or p.bookmark is not None
        ]

        buf = bytearray()
        buf.extend(HEADER_STRUCT.pack(MAGIC_BYTES, PROTOCOL_VERSION, snapshot.year, len(non_empty)))

        for page in non_empty:
            if not (0 <= page.month_index <= 11) or not (1 <= page.page_number <= 30):
                raise BinarySerializationError(
                    f"Page coordinates out of bounds: month={page.month_index}, page={page.page_number}."
                )

            title_bytes = page.title.encode("utf-8")
            body_bytes = page.body.encode("utf-8")
            bm_label_bytes = (page.bookmark.label if page.bookmark else "").encode("utf-8")

            if len(title_bytes) > 0xFFFF:
                raise BinarySerializationError("Title exceeds uint16 UTF-8 byte limit.")
            if len(bm_label_bytes) > 0xFFFF:
                raise BinarySerializationError("Bookmark label exceeds uint16 UTF-8 byte limit.")

            has_bookmark = page.bookmark is not None
            armed = bool(page.bookmark.armed) if page.bookmark else False
            prio_code = PRIORITY_TO_CODE.get(page.priority, 0)
            flags = (0x01 if has_bookmark else 0x00) | (0x02 if armed else 0x00) | ((prio_code & 0x03) << 2)

            if page.bookmark is not None:
                bm = ReminderBookmark(entity_id="tmp", color_hex=page.bookmark.color_hex)
                r, g, b = bm.to_rgb_tuple()
                hour = page.bookmark.reminder_hour if page.bookmark.reminder_hour is not None else 255
                minute = page.bookmark.reminder_minute if page.bookmark.reminder_minute is not None else 255
            else:
                r, g, b = 0, 0, 0
                hour, minute = 255, 255

            buf.extend(
                RECORD_HEAD_STRUCT.pack(
                    page.month_index,
                    page.page_number,
                    flags,
                    r,
                    g,
                    b,
                    hour,
                    minute,
                    float(page.updated_at),
                )
            )
            buf.extend(UINT16_STRUCT.pack(len(title_bytes)))
            buf.extend(title_bytes)
            buf.extend(UINT32_STRUCT.pack(len(body_bytes)))
            buf.extend(body_bytes)
            buf.extend(UINT16_STRUCT.pack(len(bm_label_bytes)))
            buf.extend(bm_label_bytes)

        checksum = self.compute_crc32(buf)
        buf.extend(UINT32_STRUCT.pack(checksum))
        return bytes(buf)

    def _decode(self, raw: bytes) -> AlmanacSnapshot:
        logger = RotatingFileLogger.get_instance()

        def _fail(msg: str) -> BinarySerializationError:
            logger.error("BinarySerializer", msg)
            return BinarySerializationError(msg)

        if not isinstance(raw, (bytes, bytearray, memoryview)):
            raise _fail("Binary input must be bytes-like.")

        data = bytes(raw)
        if len(data) < HEADER_SIZE + TRAILER_SIZE:
            raise _fail(
                f"Binary payload too short ({len(data)} bytes). Minimum is {HEADER_SIZE + TRAILER_SIZE}."
            )

        payload_end = len(data) - TRAILER_SIZE
        (stored_crc,) = UINT32_STRUCT.unpack_from(data, payload_end)
        actual_crc = self.compute_crc32(data[:payload_end])
        if stored_crc != actual_crc:
            raise _fail(
                f"CRC32 integrity check failed: expected 0x{stored_crc:08X}, computed 0x{actual_crc:08X}."
            )

        magic, version, year, record_count = HEADER_STRUCT.unpack_from(data, 0)
        if magic != MAGIC_BYTES:
            raise _fail(f"Invalid ALMN magic header bytes: {magic!r}.")
        if version != PROTOCOL_VERSION:
            raise _fail(f"Unsupported ALMN protocol version: {version}.")
        if record_count > MAX_RECORDS:
            raise _fail(f"Record count {record_count} exceeds maximum {MAX_RECORDS}.")

        offset = HEADER_SIZE
        pages: list[PageSnapshot] = []

        for idx in range(record_count):
            if offset + RECORD_HEAD_STRUCT.size + 2 > payload_end:
                raise _fail(f"Truncated record #{idx} header.")

            (
                month_index,
                page_number,
                flags,
                r,
                g,
                b,
                hour_raw,
                minute_raw,
                updated_at,
            ) = RECORD_HEAD_STRUCT.unpack_from(data, offset)
            offset += RECORD_HEAD_STRUCT.size

            if month_index > 11 or not (1 <= page_number <= 30):
                raise _fail(
                    f"Record #{idx} out-of-bounds month ({month_index}) or page ({page_number})."
                )

            has_bookmark = bool(flags & 0x01)
            reminder_armed = bool(flags & 0x02)
            prio_code = (flags >> 2) & 0x03
            priority = CODE_TO_PRIORITY.get(prio_code, "none")

            (title_len,) = UINT16_STRUCT.unpack_from(data, offset)
            offset += 2
            if offset + title_len + 4 > payload_end:
                raise _fail(f"Record #{idx} title length exceeds payload.")
            try:
                title = data[offset : offset + title_len].decode("utf-8")
            except UnicodeDecodeError as exc:
                raise _fail(f"Record #{idx} invalid UTF-8 title: {exc}") from exc
            offset += title_len

            (body_len,) = UINT32_STRUCT.unpack_from(data, offset)
            offset += 4
            if offset + body_len + 2 > payload_end:
                raise _fail(f"Record #{idx} body length exceeds payload.")
            try:
                body = data[offset : offset + body_len].decode("utf-8")
            except UnicodeDecodeError as exc:
                raise _fail(f"Record #{idx} invalid UTF-8 body: {exc}") from exc
            offset += body_len

            (bm_label_len,) = UINT16_STRUCT.unpack_from(data, offset)
            offset += 2
            if offset + bm_label_len > payload_end:
                raise _fail(f"Record #{idx} bookmark label length exceeds payload.")
            try:
                bm_label = data[offset : offset + bm_label_len].decode("utf-8")
            except UnicodeDecodeError as exc:
                raise _fail(f"Record #{idx} invalid UTF-8 bookmark label: {exc}") from exc
            offset += bm_label_len

            hour = None if hour_raw == 255 else hour_raw
            minute = None if minute_raw == 255 else minute_raw
            if hour is not None and not (0 <= hour <= 23):
                raise _fail(f"Record #{idx} reminder hour {hour} out of bounds.")
            if minute is not None and not (0 <= minute <= 59):
                raise _fail(f"Record #{idx} reminder minute {minute} out of bounds.")

            bookmark = (
                BookmarkSnapshot(
                    color_hex=ReminderBookmark.rgb_to_hex(r, g, b),
                    label=bm_label,
                    reminder_hour=hour,
                    reminder_minute=minute,
                    armed=reminder_armed,
                )
                if has_bookmark
                else None
            )

            pages.append(
                PageSnapshot(
                    month_index=month_index,
                    page_number=page_number,
                    title=title,
                    body=body,
                    priority=priority,
                    updated_at=updated_at,
                    bookmark=bookmark,
                )
            )

        if offset != payload_end:
            raise _fail(f"Unexpected trailing payload bytes: decoded {offset}, expected {payload_end}.")

        return AlmanacSnapshot(version=1, year=year, exported_at=now_epoch_ms(), pages=pages)
