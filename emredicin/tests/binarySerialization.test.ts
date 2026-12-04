import { describe, expect, it } from 'vitest';
import {
  AlmanacSnapshot,
  BinarySerializationError,
  BinarySerializer,
  crc32,
} from '@folio12/almanac-core';

describe('BinarySerializer (.almn Big-Endian Protocol & IEEE 802.3 CRC32)', () => {
  it('computes standard IEEE 802.3 CRC32 matching Python zlib.crc32', () => {
    const ascii = new TextEncoder().encode('123456789');
    expect(crc32(ascii)).toBe(0xcbf43926);
  });

  it('round-trips Latin, Cyrillic, and Turkish UTF-8 records byte-accurately', () => {
    const serializer = new BinarySerializer();
    const snapshot: AlmanacSnapshot = {
      version: 1,
      year: 2026,
      exportedAt: 1764000000000,
      pages: [
        {
          monthIndex: 0,
          pageNumber: 5,
          title: 'Archival Proofing — Проверка & Şablon',
          body: 'Multilingual test: #coursework #экзамен #proje @14:30 !high\n[x] İstanbul, Москва, Zürich',
          priority: 'high',
          updatedAt: 1764000123456,
          bookmark: {
            colorHex: '#C83E2B',
            label: 'Экзамен · Sınav',
            reminderHour: 14,
            reminderMinute: 30,
            armed: true,
          },
        },
        {
          monthIndex: 11,
          pageNumber: 30,
          title: 'Year End Note',
          body: 'Simple note without bookmark.',
          priority: 'low',
          updatedAt: 1764000999000,
          bookmark: null,
        },
      ],
    };

    const bytes = serializer.serialize(snapshot);
    // Check Magic "ALMN", version 0x01, Big-Endian year 2026, count 2
    expect(Array.from(bytes.subarray(0, 4))).toEqual([0x41, 0x4c, 0x4d, 0x4e]);
    expect(bytes[4]).toBe(0x01);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    expect(view.getUint16(5, false)).toBe(2026);
    expect(view.getUint32(7, false)).toBe(2);

    const decoded = serializer.deserialize(bytes);
    expect(decoded.year).toBe(2026);
    expect(decoded.pages.length).toBe(2);
    expect(decoded.pages[0].title).toBe(snapshot.pages[0].title);
    expect(decoded.pages[0].body).toBe(snapshot.pages[0].body);
    expect(decoded.pages[0].priority).toBe('high');
    expect(decoded.pages[0].bookmark).toEqual(snapshot.pages[0].bookmark);
    expect(decoded.pages[1].bookmark).toBeNull();
    expect(decoded.pages[1].priority).toBe('low');
  });

  it('throws BinarySerializationError when a single bit is tampered', () => {
    const serializer = new BinarySerializer();
    const bytes = serializer.serialize({
      version: 1,
      year: 2026,
      exportedAt: Date.now(),
      pages: [
        {
          monthIndex: 3,
          pageNumber: 12,
          title: 'Tamper test',
          body: 'Integrity matters',
          priority: 'med',
          updatedAt: Date.now(),
          bookmark: {
            colorHex: '#1F3FB0',
            label: 'Cobalt',
            reminderHour: 9,
            reminderMinute: 0,
            armed: false,
          },
        },
      ],
    });

    const corrupted = new Uint8Array(bytes);
    // Flip a single bit in the payload
    corrupted[18] ^= 0x01;

    expect(() => serializer.deserialize(corrupted)).toThrow(BinarySerializationError);
  });

  it('builds structured Hex & ASCII dump rows', () => {
    const serializer = new BinarySerializer();
    const bytes = serializer.serialize({
      version: 1,
      year: 2026,
      exportedAt: Date.now(),
      pages: [],
    });
    const dump = BinarySerializer.buildHexDump(bytes);
    expect(dump.rows.length).toBe(1);
    expect(dump.rows[0].ascii.startsWith('ALMN')).toBe(true);
  });
});
