import { describe, expect, it } from 'vitest';
import {
  BookmarkColorSearchStrategy,
  MonthBookModel,
  RegexSearchStrategy,
  TagSearchStrategy,
  TextProcessor,
} from '@folio12/almanac-core';

describe('TextProcessor & SearchStrategies', () => {
  it('extracts multilingual #tags, @HH:MM times, !priorities, checklists, and safe URLs', () => {
    const sample = [
      'Prepare seminar #coursework #экзамен #proje cobalt #1F3FB0 @09:15 @18:45 !med !high',
      '[ ] Review Turkish diacritics',
      '[x] Verify binary CRC32',
      'Docs: https://example.com/folio12 and javascript:alert(1)',
    ].join('\n');

    const parsed = TextProcessor.parse(sample);
    expect(parsed.tags).toEqual(['#coursework', '#экзамен', '#proje']);
    expect(parsed.times).toEqual([
      { raw: '@09:15', hour: 9, minute: 15 },
      { raw: '@18:45', hour: 18, minute: 45 },
    ]);
    expect(parsed.highestPriority).toBe('high');
    expect(parsed.checklists).toHaveLength(2);
    expect(parsed.checklists[0]).toEqual({ lineIndex: 1, checked: false, text: 'Review Turkish diacritics' });
    expect(parsed.checklists[1]).toEqual({ lineIndex: 2, checked: true, text: 'Verify binary CRC32' });
    expect(parsed.urls).toEqual(['https://example.com/folio12']);
    expect(parsed.wordCount).toBeGreaterThan(10);
  });

  it('toggles checklist checkboxes in place without disturbing surrounding lines', () => {
    const raw = 'Header\n[ ] First item\n[x] Second item';
    const toggled1 = TextProcessor.toggleChecklistLine(raw, 1);
    expect(toggled1).toBe('Header\n[x] First item\n[x] Second item');
    const toggled2 = TextProcessor.toggleChecklistLine(toggled1, 2);
    expect(toggled2).toBe('Header\n[x] First item\n[ ] Second item');
  });

  it('executes Regex, Tag, and BookmarkColor search strategies and reports syntax errors safely', () => {
    const book = new MonthBookModel(0, [
      {
        monthIndex: 0,
        pageNumber: 7,
        title: 'Winter Notes',
        body: 'Focus on #экзамен at @10:00',
        priority: 'high',
        updatedAt: Date.now(),
        bookmark: {
          colorHex: '#1F3FB0',
          label: 'Cobalt Study',
          reminderHour: 10,
          reminderMinute: 0,
          armed: true,
        },
      },
    ]);

    const regexStrat = new RegexSearchStrategy();
    const ok = regexStrat.execute([book], { pattern: 'экзамен', flags: 'iu' });
    expect(ok.error).toBeNull();
    expect(ok.matches).toHaveLength(1);
    expect(ok.matches[0].pageNumber).toBe(7);

    const bad = regexStrat.execute([book], { pattern: '[unclosed', flags: 'i' });
    expect(bad.error).not.toBeNull();
    expect(bad.matches).toHaveLength(0);

    const tagStrat = new TagSearchStrategy();
    expect(tagStrat.execute([book], { pattern: '#экзамен', flags: '' }).matches).toHaveLength(1);

    const colorStrat = new BookmarkColorSearchStrategy();
    expect(colorStrat.execute([book], { pattern: '#1F3FB0', flags: '' }).matches).toHaveLength(1);
  });
});
