import { AbstractEntity, InvalidBoundsError } from './AbstractEntity';
import { PageModel, PageSnapshot } from './PageModel';

export type QuarterId = 'Q1' | 'Q2' | 'Q3' | 'Q4';

export interface MonthMetadata {
  readonly index: number;
  readonly id: string;
  readonly quarter: QuarterId;
  readonly roman: string;
  readonly accentInk: string;
  readonly names: {
    readonly en: string;
    readonly ru: string;
    readonly tr: string;
  };
  readonly motifKey: string;
}

export const MONTHS_METADATA: readonly MonthMetadata[] = [
  {
    index: 0,
    id: 'jan',
    quarter: 'Q1',
    roman: 'I',
    accentInk: '#3B4D6B',
    names: { en: 'January', ru: 'Январь', tr: 'Ocak' },
    motifKey: 'months.jan.motif',
  },
  {
    index: 1,
    id: 'feb',
    quarter: 'Q1',
    roman: 'II',
    accentInk: '#1F3FB0',
    names: { en: 'February', ru: 'Февраль', tr: 'Şubat' },
    motifKey: 'months.feb.motif',
  },
  {
    index: 2,
    id: 'mar',
    quarter: 'Q1',
    roman: 'III',
    accentInk: '#2B5B44',
    names: { en: 'March', ru: 'Март', tr: 'Mart' },
    motifKey: 'months.mar.motif',
  },
  {
    index: 3,
    id: 'apr',
    quarter: 'Q2',
    roman: 'IV',
    accentInk: '#25523D',
    names: { en: 'April', ru: 'Апрель', tr: 'Nisan' },
    motifKey: 'months.apr.motif',
  },
  {
    index: 4,
    id: 'may',
    quarter: 'Q2',
    roman: 'V',
    accentInk: '#B87D24',
    names: { en: 'May', ru: 'Май', tr: 'Mayıs' },
    motifKey: 'months.may.motif',
  },
  {
    index: 5,
    id: 'jun',
    quarter: 'Q2',
    roman: 'VI',
    accentInk: '#C83E2B',
    names: { en: 'June', ru: 'Июнь', tr: 'Haziran' },
    motifKey: 'months.jun.motif',
  },
  {
    index: 6,
    id: 'jul',
    quarter: 'Q3',
    roman: 'VII',
    accentInk: '#C58B2A',
    names: { en: 'July', ru: 'Июль', tr: 'Temmuz' },
    motifKey: 'months.jul.motif',
  },
  {
    index: 7,
    id: 'aug',
    quarter: 'Q3',
    roman: 'VIII',
    accentInk: '#A44226',
    names: { en: 'August', ru: 'Август', tr: 'Ağustos' },
    motifKey: 'months.aug.motif',
  },
  {
    index: 8,
    id: 'sep',
    quarter: 'Q3',
    roman: 'IX',
    accentInk: '#6B3A6B',
    names: { en: 'September', ru: 'Сентябрь', tr: 'Eylül' },
    motifKey: 'months.sep.motif',
  },
  {
    index: 9,
    id: 'oct',
    quarter: 'Q4',
    roman: 'X',
    accentInk: '#C83E2B',
    names: { en: 'October', ru: 'Октябрь', tr: 'Ekim' },
    motifKey: 'months.oct.motif',
  },
  {
    index: 10,
    id: 'nov',
    quarter: 'Q4',
    roman: 'XI',
    accentInk: '#3B4D6B',
    names: { en: 'November', ru: 'Ноябрь', tr: 'Kasım' },
    motifKey: 'months.nov.motif',
  },
  {
    index: 11,
    id: 'dec',
    quarter: 'Q4',
    roman: 'XII',
    accentInk: '#1F3FB0',
    names: { en: 'December', ru: 'Декабрь', tr: 'Aralık' },
    motifKey: 'months.dec.motif',
  },
] as const;

export const PAGES_PER_BOOK = 30;

export interface ActiveBookmarkTab {
  readonly pageNumber: number;
  readonly colorHex: string;
  readonly label: string;
  readonly armed: boolean;
}

/**
 * Monthly book (0..11) holding exactly 30 PageModels.
 */
export class MonthBookModel extends AbstractEntity {
  readonly meta: MonthMetadata;
  readonly #pages: PageModel[];

  constructor(monthIndex: number, initialPages?: PageSnapshot[]) {
    if (!Number.isInteger(monthIndex) || monthIndex < 0 || monthIndex > 11) {
      throw new InvalidBoundsError('monthIndex', monthIndex, 0, 11);
    }
    const meta = MONTHS_METADATA[monthIndex];
    super(`book-${meta.id}`);
    this.meta = meta;

    const snapMap = new Map<number, PageSnapshot>();
    if (initialPages) {
      for (const snap of initialPages) {
        if (snap.monthIndex === monthIndex && snap.pageNumber >= 1 && snap.pageNumber <= PAGES_PER_BOOK) {
          snapMap.set(snap.pageNumber, snap);
        }
      }
    }

    this.#pages = [];
    for (let p = 1; p <= PAGES_PER_BOOK; p++) {
      this.#pages.push(new PageModel(monthIndex, p, snapMap.get(p)));
    }
    this.validate();
  }

  get monthIndex(): number {
    return this.meta.index;
  }

  get pages(): readonly PageModel[] {
    return this.#pages;
  }

  getPage(pageNumber: number): PageModel {
    if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > PAGES_PER_BOOK) {
      throw new InvalidBoundsError('pageNumber', pageNumber, 1, PAGES_PER_BOOK);
    }
    return this.#pages[pageNumber - 1];
  }

  getNoteCount(): number {
    let count = 0;
    for (const p of this.#pages) {
      if (p.hasContent()) count++;
    }
    return count;
  }

  getBookmarkCount(): number {
    let count = 0;
    for (const p of this.#pages) {
      if (p.bookmark !== null) count++;
    }
    return count;
  }

  getActiveBookmarkTabs(): ActiveBookmarkTab[] {
    const tabs: ActiveBookmarkTab[] = [];
    for (const p of this.#pages) {
      if (p.bookmark) {
        tabs.push({
          pageNumber: p.pageNumber,
          colorHex: p.bookmark.colorHex,
          label: p.bookmark.label,
          armed: p.bookmark.armed,
        });
      }
    }
    return tabs;
  }

  getDistinctBookmarkColors(): string[] {
    const seen = new Set<string>();
    for (const p of this.#pages) {
      if (p.bookmark) {
        seen.add(p.bookmark.colorHex);
      }
    }
    return Array.from(seen);
  }

  getNonEmptySnapshots(): PageSnapshot[] {
    return this.#pages.filter((p) => !p.isEmpty()).map((p) => p.toSnapshot());
  }

  validate(): void {
    if (this.#pages.length !== PAGES_PER_BOOK) {
      throw new InvalidBoundsError('pages.length', this.#pages.length, PAGES_PER_BOOK, PAGES_PER_BOOK);
    }
    for (const page of this.#pages) {
      page.validate();
    }
  }

  clone(): MonthBookModel {
    return new MonthBookModel(this.meta.index, this.getNonEmptySnapshots());
  }
}
