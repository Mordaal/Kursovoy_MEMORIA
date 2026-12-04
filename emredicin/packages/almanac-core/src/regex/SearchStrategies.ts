import { MonthBookModel } from '../domain/MonthBookModel';
import { PageModel } from '../domain/PageModel';
import { TextProcessor } from './TextProcessor';

export type SearchStrategyKind = 'regex' | 'tag' | 'color';

export interface SearchQuery {
  pattern: string;
  flags: string;
}

export interface SearchMatch {
  monthIndex: number;
  pageNumber: number;
  title: string;
  snippet: string;
  matchedTerm: string;
  bookmarkColor: string | null;
}

export interface SearchOutput {
  matches: SearchMatch[];
  error: string | null;
}

/**
 * Strategy pattern interface for searching across all 12 monthly books (360 pages).
 */
export interface ISearchStrategy {
  readonly kind: SearchStrategyKind;
  execute(books: readonly MonthBookModel[], query: SearchQuery): SearchOutput;
}

function buildSnippet(text: string, matchIndex: number, matchLen: number): string {
  const clean = text.replace(/\s+/g, ' ');
  if (clean.length <= 120) return clean;
  const start = Math.max(0, matchIndex - 38);
  const end = Math.min(clean.length, matchIndex + matchLen + 62);
  const prefix = start > 0 ? '...' : '';
  const suffix = end < clean.length ? '...' : '';
  return `${prefix}${clean.slice(start, end)}${suffix}`;
}

function sanitizeFlags(flags: string): string {
  const allowed = new Set(['i', 'm', 'u']);
  let out = '';
  for (const ch of flags) {
    if (allowed.has(ch) && !out.includes(ch)) out += ch;
  }
  return out;
}

export class RegexSearchStrategy implements ISearchStrategy {
  readonly kind = 'regex' as const;

  execute(books: readonly MonthBookModel[], query: SearchQuery): SearchOutput {
    const trimmed = query.pattern.trim();
    if (trimmed.length === 0) {
      return { matches: [], error: null };
    }

    let regex: RegExp;
    try {
      regex = new RegExp(trimmed, sanitizeFlags(query.flags));
    } catch (err) {
      return { matches: [], error: (err as Error).message };
    }

    const matches: SearchMatch[] = [];
    for (const book of books) {
      for (const page of book.pages) {
        const hit = this.#matchPage(page, regex);
        if (hit) matches.push(hit);
      }
    }
    return { matches, error: null };
  }

  #matchPage(page: PageModel, regex: RegExp): SearchMatch | null {
    const items = page.getItems();
    const anyMatches = items.some((item) => item.matchesQuery(regex));
    if (!anyMatches) return null;

    const combined = [
      page.note.title,
      page.note.body,
      page.bookmark ? `${page.bookmark.label} ${page.bookmark.colorHex}` : '',
    ]
      .filter(Boolean)
      .join(' — ');

    regex.lastIndex = 0;
    const execRes = regex.exec(combined);
    const term = execRes ? execRes[0] : '';
    const idx = execRes ? execRes.index : 0;

    return {
      monthIndex: page.monthIndex,
      pageNumber: page.pageNumber,
      title: page.note.title.trim() || page.bookmark?.label || '',
      snippet: buildSnippet(combined, idx, term.length),
      matchedTerm: term,
      bookmarkColor: page.bookmark?.colorHex ?? null,
    };
  }
}

export class TagSearchStrategy implements ISearchStrategy {
  readonly kind = 'tag' as const;

  execute(books: readonly MonthBookModel[], query: SearchQuery): SearchOutput {
    const raw = query.pattern.trim().toLowerCase();
    if (!raw) return { matches: [], error: null };
    const needle = raw.startsWith('#') ? raw : `#${raw}`;

    const matches: SearchMatch[] = [];
    for (const book of books) {
      for (const page of book.pages) {
        if (page.isEmpty()) continue;
        const parsed = TextProcessor.parse(`${page.note.title}\n${page.note.body}`);
        const found = parsed.tags.find((t) => t.includes(needle));
        if (found) {
          const text = page.note.body || page.note.title;
          const idx = text.toLowerCase().indexOf(found);
          matches.push({
            monthIndex: page.monthIndex,
            pageNumber: page.pageNumber,
            title: page.note.title.trim() || found,
            snippet: buildSnippet(text, Math.max(0, idx), found.length),
            matchedTerm: found,
            bookmarkColor: page.bookmark?.colorHex ?? null,
          });
        }
      }
    }
    return { matches, error: null };
  }
}

export class BookmarkColorSearchStrategy implements ISearchStrategy {
  readonly kind = 'color' as const;

  execute(books: readonly MonthBookModel[], query: SearchQuery): SearchOutput {
    const raw = query.pattern.trim().toUpperCase();
    const matches: SearchMatch[] = [];

    for (const book of books) {
      for (const page of book.pages) {
        const bm = page.bookmark;
        if (!bm) continue;
        if (raw.length === 0 || bm.colorHex.includes(raw) || bm.label.toUpperCase().includes(raw)) {
          matches.push({
            monthIndex: page.monthIndex,
            pageNumber: page.pageNumber,
            title: page.note.title.trim() || bm.label || bm.colorHex,
            snippet: page.note.body.trim().slice(0, 120) || bm.getSummary('en'),
            matchedTerm: bm.colorHex,
            bookmarkColor: bm.colorHex,
          });
        }
      }
    }
    return { matches, error: null };
  }
}

export function createSearchStrategy(kind: SearchStrategyKind): ISearchStrategy {
  switch (kind) {
    case 'tag':
      return new TagSearchStrategy();
    case 'color':
      return new BookmarkColorSearchStrategy();
    case 'regex':
    default:
      return new RegexSearchStrategy();
  }
}

/**
 * Safely splits text into plain and highlighted segments for DOM rendering without raw innerHTML injection.
 */
export function splitHighlightSegments(
  text: string,
  pattern: string,
  flags: string,
  kind: SearchStrategyKind
): Array<{ text: string; mark: boolean }> {
  if (!pattern.trim()) return [{ text, mark: false }];

  let regex: RegExp;
  try {
    if (kind === 'regex') {
      const safe = sanitizeFlags(flags);
      regex = new RegExp(pattern, safe.includes('g') ? safe : `${safe}g`);
    } else {
      const escaped = pattern.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      regex = new RegExp(escaped, 'gi');
    }
  } catch {
    return [{ text, mark: false }];
  }

  const segments: Array<{ text: string; mark: boolean }> = [];
  let lastIndex = 0;
  let safety = 0;

  for (const m of text.matchAll(regex)) {
    if (safety++ > 100) break;
    const idx = m.index ?? 0;
    const len = m[0].length;
    if (len === 0) continue;
    if (idx > lastIndex) {
      segments.push({ text: text.slice(lastIndex, idx), mark: false });
    }
    segments.push({ text: m[0], mark: true });
    lastIndex = idx + len;
  }

  if (lastIndex < text.length) {
    segments.push({ text: text.slice(lastIndex), mark: false });
  }
  return segments.length > 0 ? segments : [{ text, mark: false }];
}
