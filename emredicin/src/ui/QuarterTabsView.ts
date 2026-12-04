import { LocalizationService, MONTHS_METADATA, QuarterId } from '@folio12/almanac-core';

type TabKey = 'ALL' | QuarterId;

const TAB_TARGET_MONTH: Record<TabKey, number> = {
  ALL: 0,
  Q1: 0,
  Q2: 3,
  Q3: 6,
  Q4: 9,
};

/**
 * Five boxed 1px-shared Quarter Tabs (ALL, Q1, Q2, Q3, Q4) with sliding/stretching cobalt indicator.
 */
export class QuarterTabsView {
  readonly element: HTMLElement;
  readonly #indicator: HTMLDivElement;
  readonly #buttons = new Map<TabKey, HTMLButtonElement>();
  readonly #onSelectMonth: (monthIndex: number) => void;

  #activeQuarter: QuarterId = 'Q1';

  constructor(initialMonth: number, onSelectMonth: (monthIndex: number) => void) {
    this.#onSelectMonth = onSelectMonth;
    this.#activeQuarter = MONTHS_METADATA[((initialMonth % 12) + 12) % 12].quarter;

    this.element = document.createElement('nav');
    this.element.className = 'quarter-tabs';

    const track = document.createElement('div');
    track.className = 'quarter-track';

    this.#indicator = document.createElement('div');
    this.#indicator.className = 'tab-ind';
    this.#indicator.setAttribute('aria-hidden', 'true');
    track.appendChild(this.#indicator);

    const keys: TabKey[] = ['ALL', 'Q1', 'Q2', 'Q3', 'Q4'];
    for (const key of keys) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lbl quarter-btn';
      btn.dataset.quarter = key;
      btn.addEventListener('click', () => {
        this.#onSelectMonth(TAB_TARGET_MONTH[key]);
      });
      this.#buttons.set(key, btn);
      track.appendChild(btn);
    }

    this.element.appendChild(track);
    window.addEventListener('resize', () => this.#positionIndicator());

    this.updateLocale();
    requestAnimationFrame(() => this.#positionIndicator());
  }

  setActiveMonth(monthIndex: number): void {
    const safe = ((monthIndex % 12) + 12) % 12;
    this.#activeQuarter = MONTHS_METADATA[safe].quarter;
    this.#updateActiveClasses();
    this.#positionIndicator();
  }

  updateLocale(): void {
    const i18n = LocalizationService.getInstance();
    this.element.setAttribute('aria-label', i18n.t('quarters.navLabel'));
    this.#buttons.get('ALL')!.textContent = i18n.t('quarters.all');
    this.#buttons.get('Q1')!.textContent = i18n.t('quarters.q1');
    this.#buttons.get('Q2')!.textContent = i18n.t('quarters.q2');
    this.#buttons.get('Q3')!.textContent = i18n.t('quarters.q3');
    this.#buttons.get('Q4')!.textContent = i18n.t('quarters.q4');
    this.#updateActiveClasses();
    requestAnimationFrame(() => this.#positionIndicator());
  }

  #updateActiveClasses(): void {
    for (const [key, btn] of this.#buttons.entries()) {
      // ALL jumps to January and is never highlighted per spec
      const isActive = key !== 'ALL' && key === this.#activeQuarter;
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-current', isActive ? 'true' : 'false');
    }
  }

  #positionIndicator(): void {
    const activeBtn = this.#buttons.get(this.#activeQuarter);
    if (!activeBtn) return;
    const left = activeBtn.offsetLeft;
    const width = activeBtn.offsetWidth;
    if (width <= 0) return;
    this.#indicator.style.width = `${width}px`;
    this.#indicator.style.transform = `translateX(${left}px)`;
  }
}
