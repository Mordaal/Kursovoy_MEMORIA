import { LocalizationService, MONTHS_METADATA } from '@folio12/almanac-core';
import { AlmanacStore } from '../state/AlmanacStore';

function getSeasonKey(monthIndex: number): string {
  if (monthIndex === 11 || monthIndex <= 1) return 'seasons.winter';
  if (monthIndex >= 2 && monthIndex <= 4) return 'seasons.spring';
  if (monthIndex >= 5 && monthIndex <= 7) return 'seasons.summer';
  return 'seasons.autumn';
}

/**
 * 3-line directional masked caption below the 3D shelf.
 * Uses WAAPI translateY(±105%) inside overflow:hidden slots (650ms, zero opacity fades).
 */
export class CaptionView {
  readonly element: HTMLElement;
  readonly #store: AlmanacStore;

  readonly #titleMask: HTMLDivElement;
  readonly #metaMask: HTMLDivElement;
  readonly #yearMask: HTMLDivElement;

  #currentMonth: number;

  constructor(store: AlmanacStore, initialMonth: number) {
    this.#store = store;
    this.#currentMonth = ((initialMonth % 12) + 12) % 12;

    this.element = document.createElement('section');
    this.element.className = 'shelf-caption';
    this.element.setAttribute('aria-live', 'polite');

    this.#titleMask = document.createElement('div');
    this.#titleMask.className = 'cap-mask cap-title-mask';

    this.#metaMask = document.createElement('div');
    this.#metaMask.className = 'cap-mask cap-meta-mask';

    this.#yearMask = document.createElement('div');
    this.#yearMask.className = 'cap-mask cap-year-mask';

    this.element.append(this.#titleMask, this.#metaMask, this.#yearMask);
    this.renderImmediate(this.#currentMonth);
  }

  renderImmediate(monthIndex: number): void {
    this.#currentMonth = ((monthIndex % 12) + 12) % 12;
    const { title, meta, year } = this.#computeLines(this.#currentMonth);
    this.#setDirect(this.#titleMask, 'cap-title', title);
    this.#setDirect(this.#metaMask, 'lbl cap-meta', meta);
    this.#setDirect(this.#yearMask, 'lbl cap-year', year);
  }

  swapToMonth(monthIndex: number, direction: number): void {
    const safe = ((monthIndex % 12) + 12) % 12;
    this.#currentMonth = safe;
    const { title, meta, year } = this.#computeLines(safe);

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      this.renderImmediate(safe);
      return;
    }

    const dir = direction >= 0 ? 1 : -1;
    this.#animateSwap(this.#titleMask, 'cap-title', title, dir);
    this.#animateSwap(this.#metaMask, 'lbl cap-meta', meta, dir);
    this.#animateSwap(this.#yearMask, 'lbl cap-year', year, dir);
  }

  refreshCounts(): void {
    this.renderImmediate(this.#currentMonth);
  }

  #computeLines(monthIndex: number): { title: string; meta: string; year: string } {
    const i18n = LocalizationService.getInstance();
    const meta = MONTHS_METADATA[monthIndex];
    const book = this.#store.getBook(monthIndex);

    const title = meta.names[i18n.locale];
    const season = i18n.t(getSeasonKey(monthIndex));
    const notes = i18n.formatNumber(book.getNoteCount());
    const bookmarks = i18n.formatNumber(book.getBookmarkCount());

    return {
      title,
      meta: i18n.t('shelf.captionMeta', {
        roman: meta.roman,
        season,
        notes,
        bookmarks,
      }),
      year: i18n.t('shelf.captionYear', { year: this.#store.year }),
    };
  }

  #setDirect(maskEl: HTMLElement, className: string, text: string): void {
    maskEl.textContent = '';
    const span = document.createElement('span');
    span.className = className;
    span.textContent = text;
    maskEl.appendChild(span);
  }

  #animateSwap(maskEl: HTMLElement, className: string, nextText: string, dir: number): void {
    const existing = Array.from(maskEl.children) as HTMLElement[];
    const incoming = document.createElement('span');
    incoming.className = className;
    incoming.textContent = nextText;
    maskEl.appendChild(incoming);

    const easing = 'cubic-bezier(0.2, 0.8, 0.2, 1)';
    const duration = 650;

    for (const prev of existing) {
      prev.classList.add('is-exiting');
      const outAnim = prev.animate(
        [{ transform: 'translateY(0%)' }, { transform: `translateY(${-dir * 105}%)` }],
        { duration, easing, fill: 'forwards' }
      );
      outAnim.onfinish = () => prev.remove();
    }

    incoming.animate(
      [{ transform: `translateY(${dir * 105}%)` }, { transform: 'translateY(0%)' }],
      { duration, easing, fill: 'both' }
    );
  }
}
