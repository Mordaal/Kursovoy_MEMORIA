import { PriorityLevel } from '../domain/PageModel';

export interface ParsedChecklistMatch {
  lineIndex: number;
  checked: boolean;
  text: string;
}

export interface ParsedTimeMatch {
  raw: string;
  hour: number;
  minute: number;
}

export interface ParsedNoteMetadata {
  tags: string[];
  times: ParsedTimeMatch[];
  priorities: PriorityLevel[];
  highestPriority: PriorityLevel;
  checklists: ParsedChecklistMatch[];
  urls: string[];
  wordCount: number;
  charCount: number;
}

// Unicode-aware patterns supporting Latin, Cyrillic, and Turkish scripts (excludes #RRGGBB hex codes)
const TAG_REGEX = /(?:^|[\s(])(#(?![0-9A-Fa-f]{6}\b)\p{L}[\p{L}\p{N}_-]{0,39})/gu;
const TIME_REGEX = /(?:^|[\s(])@([01]\d|2[0-3]):([0-5]\d)\b/g;
const PRIORITY_REGEX = /(?:^|[\s(])!(high|med|low)\b/gi;
const CHECKLIST_LINE_REGEX = /^(\s*(?:[-*]\s+)?)\[([ xX])\]\s*(.*)$/;
const URL_REGEX = /\bhttps?:\/\/[^\s<>()"']+/gi;

const PRIORITY_RANK: Record<PriorityLevel, number> = {
  none: 0,
  low: 1,
  med: 2,
  high: 3,
};

/**
 * Unicode RegExp parser for extracting structured metadata from notebook text.
 */
export class TextProcessor {
  static parse(text: string): ParsedNoteMetadata {
    const source = text ?? '';

    const tagsSet = new Set<string>();
    for (const m of source.matchAll(TAG_REGEX)) {
      if (m[1]) tagsSet.add(m[1].toLowerCase());
    }

    const times: ParsedTimeMatch[] = [];
    const seenTimes = new Set<string>();
    for (const m of source.matchAll(TIME_REGEX)) {
      const hour = parseInt(m[1], 10);
      const minute = parseInt(m[2], 10);
      const raw = `@${m[1]}:${m[2]}`;
      if (!seenTimes.has(raw)) {
        seenTimes.add(raw);
        times.push({ raw, hour, minute });
      }
    }

    const prioritiesSet = new Set<PriorityLevel>();
    let highestPriority: PriorityLevel = 'none';
    for (const m of source.matchAll(PRIORITY_REGEX)) {
      const lvl = m[1].toLowerCase() as PriorityLevel;
      prioritiesSet.add(lvl);
      if (PRIORITY_RANK[lvl] > PRIORITY_RANK[highestPriority]) {
        highestPriority = lvl;
      }
    }

    const checklists: ParsedChecklistMatch[] = [];
    const lines = source.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const match = CHECKLIST_LINE_REGEX.exec(lines[i]);
      if (match) {
        checklists.push({
          lineIndex: i,
          checked: match[2].toLowerCase() === 'x',
          text: match[3].trim(),
        });
      }
    }

    const urlsSet = new Set<string>();
    for (const m of source.matchAll(URL_REGEX)) {
      const cleaned = m[0].replace(/[.,;:!?]+$/, '');
      if (TextProcessor.isSafeUrl(cleaned)) {
        urlsSet.add(cleaned);
      }
    }

    const trimmed = source.trim();
    const wordCount = trimmed.length === 0 ? 0 : trimmed.split(/\s+/).length;

    return {
      tags: Array.from(tagsSet),
      times,
      priorities: Array.from(prioritiesSet),
      highestPriority,
      checklists,
      urls: Array.from(urlsSet),
      wordCount,
      charCount: source.length,
    };
  }

  /**
   * Toggles [ ] <-> [x] on the specified 0-based line index without altering surrounding text.
   */
  static toggleChecklistLine(text: string, lineIndex: number): string {
    const lines = text.split('\n');
    if (lineIndex < 0 || lineIndex >= lines.length) return text;
    const match = CHECKLIST_LINE_REGEX.exec(lines[lineIndex]);
    if (!match) return text;
    const nextBox = match[2].toLowerCase() === 'x' ? ' ' : 'x';
    lines[lineIndex] = `${match[1]}[${nextBox}] ${match[3]}`;
    return lines.join('\n');
  }

  static isSafeUrl(raw: string): boolean {
    try {
      const u = new URL(raw);
      return u.protocol === 'http:' || u.protocol === 'https:';
    } catch {
      return false;
    }
  }
}
