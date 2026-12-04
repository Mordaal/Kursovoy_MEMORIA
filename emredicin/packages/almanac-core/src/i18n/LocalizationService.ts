export type SupportedLocale = 'en' | 'ru' | 'tr';

export type LocaleCatalog = Record<string, string>;

const BCP47_MAP: Record<SupportedLocale, string> = {
  en: 'en-US',
  ru: 'ru-RU',
  tr: 'tr-TR',
};

/**
 * Singleton localization service with interpolation and Intl Date/Number/RelativeTime formatters.
 */
export class LocalizationService {
  static #instance: LocalizationService | null = null;

  #locale: SupportedLocale = 'en';
  readonly #catalogs = new Map<SupportedLocale, LocaleCatalog>();
  readonly #listeners = new Set<(locale: SupportedLocale) => void>();

  private constructor() {}

  static getInstance(): LocalizationService {
    if (!LocalizationService.#instance) {
      LocalizationService.#instance = new LocalizationService();
    }
    return LocalizationService.#instance;
  }

  static resetForTests(): LocalizationService {
    LocalizationService.#instance = new LocalizationService();
    return LocalizationService.#instance;
  }

  registerCatalog(locale: SupportedLocale, catalog: LocaleCatalog): void {
    this.#catalogs.set(locale, { ...catalog });
  }

  get locale(): SupportedLocale {
    return this.#locale;
  }

  get bcp47(): string {
    return BCP47_MAP[this.#locale];
  }

  setLocale(locale: SupportedLocale): void {
    if (this.#locale === locale) return;
    this.#locale = locale;
    for (const listener of this.#listeners) {
      listener(locale);
    }
  }

  subscribe(listener: (locale: SupportedLocale) => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  t(key: string, params?: Record<string, string | number>): string {
    const active = this.#catalogs.get(this.#locale);
    const fallback = this.#catalogs.get('en');
    let raw = active?.[key] ?? fallback?.[key] ?? key;

    if (params) {
      for (const [paramKey, val] of Object.entries(params)) {
        raw = raw.replaceAll(`{${paramKey}}`, String(val));
      }
    }
    return raw;
  }

  formatNumber(value: number): string {
    return new Intl.NumberFormat(this.bcp47).format(value);
  }

  formatFullDate(year: number, monthIndex: number, pageNumber: number): string {
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    if (pageNumber > daysInMonth) {
      const monthName = new Intl.DateTimeFormat(this.bcp47, { month: 'long' }).format(
        new Date(year, monthIndex, 1)
      );
      return `${monthName} · ${this.t('page.extraNote')} ${String(pageNumber).padStart(2, '0')}`;
    }
    const date = new Date(year, monthIndex, pageNumber);
    return new Intl.DateTimeFormat(this.bcp47, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(date);
  }

  formatShortWeekday(year: number, monthIndex: number, pageNumber: number): {
    label: string;
    isExtraNote: boolean;
  } {
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    if (pageNumber > daysInMonth) {
      return { label: this.t('page.extraNoteShort'), isExtraNote: true };
    }
    const date = new Date(year, monthIndex, pageNumber);
    const weekday = new Intl.DateTimeFormat(this.bcp47, { weekday: 'short' }).format(date);
    return { label: weekday, isExtraNote: false };
  }

  formatRelativeTime(timestamp: number, now: number = Date.now()): string {
    const diffSec = Math.round((timestamp - now) / 1000);
    const abs = Math.abs(diffSec);
    const rtf = new Intl.RelativeTimeFormat(this.bcp47, { numeric: 'auto' });

    if (abs < 60) return rtf.format(diffSec, 'second');
    const diffMin = Math.round(diffSec / 60);
    if (Math.abs(diffMin) < 60) return rtf.format(diffMin, 'minute');
    const diffHr = Math.round(diffMin / 60);
    if (Math.abs(diffHr) < 24) return rtf.format(diffHr, 'hour');
    const diffDay = Math.round(diffHr / 24);
    return rtf.format(diffDay, 'day');
  }

  formatTimeStamp(timestamp: number): string {
    return new Intl.DateTimeFormat(this.bcp47, {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(new Date(timestamp));
  }
}
