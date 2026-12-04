import { AbstractSerializer, AlmanacSnapshot, BinarySerializationError } from './ISerializer';
import { crc32 } from './Crc32';
import { CODE_TO_PRIORITY, PageSnapshot, PRIORITY_TO_CODE } from '../domain/PageModel';
import { ReminderBookmark } from '../domain/ReminderBookmark';

const MAGIC_BYTES = [0x41, 0x4c, 0x4d, 0x4e] as const; // "ALMN"
const PROTOCOL_VERSION = 0x01;
const HEADER_SIZE = 11; // 4 magic + 1 version + 2 year + 4 count
const TRAILER_SIZE = 4; // 4 CRC32
const FIXED_RECORD_HEAD = 1 + 1 + 1 + 3 + 1 + 1 + 8; // 16 bytes before variable UTF-8 lengths

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8', { fatal: true });

export interface HexDumpRow {
  offset: number;
  bytes: number[];
  section: 'header' | 'record' | 'crc32';
  ascii: string;
}

/**
 * Custom Big-Endian .almn binary protocol serializer with IEEE 802.3 CRC32 verification.
 * Byte-compatible with Python struct/zlib.crc32 backend.
 */
export class BinarySerializer extends AbstractSerializer<Uint8Array> {
  readonly formatName = 'ALMN Binary';
  readonly fileExtension = '.almn';
  readonly mimeType = 'application/octet-stream';

  serialize(data: AlmanacSnapshot): Uint8Array {
    this.validateSnapshot(data);

    const nonEmptyPages = data.pages.filter(
      (p) => p.title.trim().length > 0 || p.body.trim().length > 0 || p.bookmark !== null
    );

    const encodedRecords = nonEmptyPages.map((p) => {
      const titleBytes = textEncoder.encode(p.title);
      const bodyBytes = textEncoder.encode(p.body);
      const bmLabelBytes = textEncoder.encode(p.bookmark?.label ?? '');
      if (titleBytes.length > 0xffff) {
        throw new BinarySerializationError('Title exceeds Uint16 UTF-8 byte limit.');
      }
      if (bmLabelBytes.length > 0xffff) {
        throw new BinarySerializationError('Bookmark label exceeds Uint16 UTF-8 byte limit.');
      }
      return {
        page: p,
        titleBytes,
        bodyBytes,
        bmLabelBytes,
        byteLength: FIXED_RECORD_HEAD + 2 + titleBytes.length + 4 + bodyBytes.length + 2 + bmLabelBytes.length,
      };
    });

    const payloadSize =
      HEADER_SIZE + encodedRecords.reduce((acc, rec) => acc + rec.byteLength, 0);
    const totalSize = payloadSize + TRAILER_SIZE;

    const buffer = new ArrayBuffer(totalSize);
    const view = new DataView(buffer);
    const out = new Uint8Array(buffer);

    // Header (11 bytes, Big-Endian)
    out[0] = MAGIC_BYTES[0];
    out[1] = MAGIC_BYTES[1];
    out[2] = MAGIC_BYTES[2];
    out[3] = MAGIC_BYTES[3];
    view.setUint8(4, PROTOCOL_VERSION);
    view.setUint16(5, data.year, false);
    view.setUint32(7, encodedRecords.length, false);

    let offset = HEADER_SIZE;

    for (const rec of encodedRecords) {
      const { page, titleBytes, bodyBytes, bmLabelBytes } = rec;
      const hasBookmark = page.bookmark !== null;
      const armed = Boolean(page.bookmark?.armed);
      const prioCode = PRIORITY_TO_CODE[page.priority] ?? 0;
      const flags =
        (hasBookmark ? 0x01 : 0x00) |
        (armed ? 0x02 : 0x00) |
        ((prioCode & 0x03) << 2);

      let r = 0;
      let g = 0;
      let b = 0;
      if (page.bookmark) {
        const bm = new ReminderBookmark({
          id: 'tmp',
          colorHex: page.bookmark.colorHex,
        });
        [r, g, b] = bm.toRgbTuple();
      }

      const hour = page.bookmark?.reminderHour ?? 255;
      const minute = page.bookmark?.reminderMinute ?? 255;

      view.setUint8(offset, page.monthIndex);
      offset += 1;
      view.setUint8(offset, page.pageNumber);
      offset += 1;
      view.setUint8(offset, flags);
      offset += 1;
      view.setUint8(offset, r);
      view.setUint8(offset + 1, g);
      view.setUint8(offset + 2, b);
      offset += 3;
      view.setUint8(offset, hour);
      offset += 1;
      view.setUint8(offset, minute);
      offset += 1;
      view.setFloat64(offset, page.updatedAt, false);
      offset += 8;

      view.setUint16(offset, titleBytes.length, false);
      offset += 2;
      out.set(titleBytes, offset);
      offset += titleBytes.length;

      view.setUint32(offset, bodyBytes.length, false);
      offset += 4;
      out.set(bodyBytes, offset);
      offset += bodyBytes.length;

      view.setUint16(offset, bmLabelBytes.length, false);
      offset += 2;
      out.set(bmLabelBytes, offset);
      offset += bmLabelBytes.length;
    }

    const checksum = crc32(out.subarray(0, payloadSize));
    view.setUint32(payloadSize, checksum, false);

    return out;
  }

  deserialize(raw: Uint8Array): AlmanacSnapshot {
    if (!(raw instanceof Uint8Array)) {
      throw new BinarySerializationError('Binary input must be a Uint8Array.');
    }
    if (raw.byteLength < HEADER_SIZE + TRAILER_SIZE) {
      throw new BinarySerializationError(
        `Binary payload too short (${raw.byteLength} bytes). Minimum is ${HEADER_SIZE + TRAILER_SIZE}.`
      );
    }

    const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
    const payloadEnd = raw.byteLength - TRAILER_SIZE;

    // Verify CRC32 first before decoding any untrusted lengths
    const expectedCrc = view.getUint32(payloadEnd, false);
    const actualCrc = crc32(raw.subarray(0, payloadEnd));
    if (expectedCrc !== actualCrc) {
      throw new BinarySerializationError(
        `CRC32 integrity check failed: expected 0x${expectedCrc.toString(16).toUpperCase().padStart(8, '0')}, computed 0x${actualCrc.toString(16).toUpperCase().padStart(8, '0')}.`
      );
    }

    // Verify Magic
    for (let i = 0; i < MAGIC_BYTES.length; i++) {
      if (raw[i] !== MAGIC_BYTES[i]) {
        throw new BinarySerializationError('Invalid ALMN magic header bytes.');
      }
    }

    const version = view.getUint8(4);
    if (version !== PROTOCOL_VERSION) {
      throw new BinarySerializationError(`Unsupported ALMN protocol version: ${version}`);
    }

    const year = view.getUint16(5, false);
    const recordCount = view.getUint32(7, false);

    const pages: PageSnapshot[] = [];
    let offset = HEADER_SIZE;

    for (let i = 0; i < recordCount; i++) {
      if (offset + FIXED_RECORD_HEAD + 2 > payloadEnd) {
        throw new BinarySerializationError(`Truncated record #${i} header.`);
      }

      const monthIndex = view.getUint8(offset);
      offset += 1;
      const pageNumber = view.getUint8(offset);
      offset += 1;
      if (monthIndex > 11 || pageNumber < 1 || pageNumber > 30) {
        throw new BinarySerializationError(
          `Record #${i} out-of-bounds month (${monthIndex}) or page (${pageNumber}).`
        );
      }

      const flags = view.getUint8(offset);
      offset += 1;
      const hasBookmark = (flags & 0x01) !== 0;
      const reminderArmed = (flags & 0x02) !== 0;
      const prioCode = (flags >>> 2) & 0x03;
      const priority = CODE_TO_PRIORITY[prioCode] ?? 'none';

      const r = view.getUint8(offset);
      const g = view.getUint8(offset + 1);
      const b = view.getUint8(offset + 2);
      offset += 3;

      const reminderHourRaw = view.getUint8(offset);
      offset += 1;
      const reminderMinuteRaw = view.getUint8(offset);
      offset += 1;

      const updatedAt = view.getFloat64(offset, false);
      offset += 8;

      const titleLen = view.getUint16(offset, false);
      offset += 2;
      if (offset + titleLen + 4 > payloadEnd) {
        throw new BinarySerializationError(`Record #${i} title length exceeds payload.`);
      }
      const title = textDecoder.decode(raw.subarray(offset, offset + titleLen));
      offset += titleLen;

      const bodyLen = view.getUint32(offset, false);
      offset += 4;
      if (offset + bodyLen + 2 > payloadEnd) {
        throw new BinarySerializationError(`Record #${i} body length exceeds payload.`);
      }
      const body = textDecoder.decode(raw.subarray(offset, offset + bodyLen));
      offset += bodyLen;

      const bmLabelLen = view.getUint16(offset, false);
      offset += 2;
      if (offset + bmLabelLen > payloadEnd) {
        throw new BinarySerializationError(`Record #${i} bookmark label length exceeds payload.`);
      }
      const bmLabel = textDecoder.decode(raw.subarray(offset, offset + bmLabelLen));
      offset += bmLabelLen;

      const reminderHour = reminderHourRaw === 255 ? null : reminderHourRaw;
      const reminderMinute = reminderMinuteRaw === 255 ? null : reminderMinuteRaw;

      pages.push({
        monthIndex,
        pageNumber,
        title,
        body,
        priority,
        updatedAt,
        bookmark: hasBookmark
          ? {
              colorHex: ReminderBookmark.rgbToHex(r, g, b),
              label: bmLabel,
              reminderHour,
              reminderMinute,
              armed: reminderArmed,
            }
          : null,
      });
    }

    if (offset !== payloadEnd) {
      throw new BinarySerializationError(
        `Unexpected trailing payload bytes: decoded ${offset}, expected ${payloadEnd}.`
      );
    }

    return {
      version: 1,
      year,
      exportedAt: Date.now(),
      pages,
    };
  }

  /**
   * Produces structured 16-byte rows annotating Header, Record, and CRC32 segments for the Hex Viewer.
   */
  static buildHexDump(bytes: Uint8Array, maxRows: number = 64): { rows: HexDumpRow[]; truncated: boolean } {
    const total = bytes.length;
    const crcStart = Math.max(0, total - TRAILER_SIZE);
    const rows: HexDumpRow[] = [];

    for (let offset = 0; offset < total && rows.length < maxRows; offset += 16) {
      const slice = Array.from(bytes.subarray(offset, Math.min(total, offset + 16)));
      const section: HexDumpRow['section'] =
        offset < HEADER_SIZE ? 'header' : offset >= crcStart ? 'crc32' : 'record';
      const ascii = slice
        .map((byte) => (byte >= 32 && byte <= 126 ? String.fromCharCode(byte) : '.'))
        .join('');
      rows.push({ offset, bytes: slice, section, ascii });
    }

    return { rows, truncated: total > maxRows * 16 };
  }
}
