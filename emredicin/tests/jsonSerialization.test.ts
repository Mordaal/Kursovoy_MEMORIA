import { describe, expect, it } from 'vitest';
import {
  AlmanacSnapshot,
  JsonSerializationError,
  JsonSerializer,
} from '@folio12/almanac-core';

describe('JsonSerializer (Schema v1)', () => {
  const serializer = new JsonSerializer();

  it('serializes and deserializes a valid AlmanacSnapshot', () => {
    const snap: AlmanacSnapshot = {
      version: 1,
      year: 2026,
      exportedAt: 1764000000000,
      pages: [
        {
          monthIndex: 5,
          pageNumber: 18,
          title: 'Solstice Notes',
          body: 'Review #summer @18:00',
          priority: 'med',
          updatedAt: 1764000000000,
          bookmark: {
            colorHex: '#2B5B44',
            label: 'Solstice',
            reminderHour: 18,
            reminderMinute: 0,
            armed: true,
          },
        },
      ],
    };

    const raw = serializer.serialize(snap);
    const parsed = serializer.deserialize(raw);
    expect(parsed.year).toBe(2026);
    expect(parsed.pages).toHaveLength(1);
    expect(parsed.pages[0].bookmark?.colorHex).toBe('#2B5B44');
  });

  it('rejects malformed JSON, unsupported versions, and invalid bookmark colors', () => {
    expect(() => serializer.deserialize('{bad json')).toThrow(JsonSerializationError);
    expect(() =>
      serializer.deserialize(JSON.stringify({ version: 2, year: 2026, pages: [] }))
    ).toThrow(JsonSerializationError);
    expect(() =>
      serializer.deserialize(
        JSON.stringify({
          version: 1,
          year: 2026,
          pages: [
            {
              monthIndex: 0,
              pageNumber: 1,
              title: 'Bad color',
              body: '',
              priority: 'none',
              updatedAt: 1,
              bookmark: { colorHex: 'red', label: '', reminderHour: null, reminderMinute: null, armed: false },
            },
          ],
        })
      )
    ).toThrow(JsonSerializationError);
  });
});
