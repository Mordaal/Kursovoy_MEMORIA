import { LocalizationService, SupportedLocale } from '@folio12/almanac-core';
import { AlmanacStore } from '../state/AlmanacStore';

export interface TopBarCallbacks {
  onOpenVault: () => void;
  onJumpToday: () => void;
  onChangeYear: (year: number) => void;
  onChangeLocale: (locale: SupportedLocale) => void;
}

/**
 * Fixed editorial top bar: Left (VAULT, TODAY), Center (2-line Cobalt Logo), Right (Sync badge, Year, EN|RU|TR).
 */
export class TopBarView {
  readonly element: HTMLElement;
  readonly #store: AlmanacStore;
  readonly #callbacks: TopBarCallbacks;

  readonly #vaultBtn: HTMLButtonElement;
  readonly #todayBtn: HTMLButtonElement;
  readonly #brandTitle: HTMLSpanElement;
  readonly #brandSub: HTMLSpanElement;
  readonly #modeBadge: HTMLSpanElement;
  readonly #yearPrevBtn: HTMLButtonElement;
  readonly #yearLabel: HTMLSpanElement;
  readonly #yearNextBtn: HTMLButtonElement;
  readonly #langButtons: Map<SupportedLocale, HTMLButtonElement> = new Map();
  readonly #themeToggleBtn: HTMLButtonElement;

  #syncMode: 'local' | 'api' = 'local';

  constructor(store: AlmanacStore, callbacks: TopBarCallbacks) {
    this.#store = store;
    this.#callbacks = callbacks;

    this.element = document.createElement('header');
    this.element.className = 'topbar';

    // Left Zone
    const left = document.createElement('div');
    left.className = 'topbar-left';

    this.#vaultBtn = document.createElement('button');
    this.#vaultBtn.type = 'button';
    this.#vaultBtn.className = 'lbl box btn-action';
    this.#vaultBtn.addEventListener('click', () => this.#callbacks.onOpenVault());

    this.#todayBtn = document.createElement('button');
    this.#todayBtn.type = 'button';
    this.#todayBtn.className = 'lbl box btn-action';
    this.#todayBtn.addEventListener('click', () => this.#callbacks.onJumpToday());

    left.append(this.#vaultBtn, this.#todayBtn);

    // Center Zone: Two-line Cobalt Logo
    const center = document.createElement('div');
    center.className = 'topbar-brand';

    this.#brandTitle = document.createElement('span');
    this.#brandTitle.className = 'brand-title';

    this.#brandSub = document.createElement('span');
    this.#brandSub.className = 'brand-sub';

    center.append(this.#brandTitle, this.#brandSub);

    // Right Zone
    const right = document.createElement('div');
    right.className = 'topbar-right';

    this.#modeBadge = document.createElement('span');
    this.#modeBadge.className = 'lbl mode-badge';

    // Year control
    const yearCtrl = document.createElement('div');
    yearCtrl.className = 'seg-group year-ctrl';

    this.#yearPrevBtn = document.createElement('button');
    this.#yearPrevBtn.type = 'button';
    this.#yearPrevBtn.className = 'lbl box seg-btn year-step';
    this.#yearPrevBtn.textContent = '‹';
    this.#yearPrevBtn.addEventListener('click', () => this.#callbacks.onChangeYear(this.#store.year - 1));

    this.#yearLabel = document.createElement('span');
    this.#yearLabel.className = 'lbl box seg-btn year-val';

    this.#yearNextBtn = document.createElement('button');
    this.#yearNextBtn.type = 'button';
    this.#yearNextBtn.className = 'lbl box seg-btn year-step';
    this.#yearNextBtn.textContent = '›';
    this.#yearNextBtn.addEventListener('click', () => this.#callbacks.onChangeYear(this.#store.year + 1));

    yearCtrl.append(this.#yearPrevBtn, this.#yearLabel, this.#yearNextBtn);

    // Segmented 1px-shared EN | RU | TR language switcher
    const langGroup = document.createElement('div');
    langGroup.className = 'seg-group lang-ctrl';
    langGroup.setAttribute('role', 'group');

    const locales: SupportedLocale[] = ['en', 'ru', 'tr'];
    for (const loc of locales) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lbl box seg-btn lang-btn';
      btn.textContent = loc.toUpperCase();
      btn.dataset.locale = loc;
      btn.addEventListener('click', () => this.#callbacks.onChangeLocale(loc));
      this.#langButtons.set(loc, btn);
      langGroup.appendChild(btn);
    }

    // Theme toggle button (Light / Dark mode)
    this.#themeToggleBtn = document.createElement('button');
    this.#themeToggleBtn.type = 'button';
    this.#themeToggleBtn.className = 'lbl box seg-btn theme-toggle-btn';
    this.#themeToggleBtn.addEventListener('click', () => {
      const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
      const next = isDark ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem('folio12_theme', next);
      this.render();
    });

    right.append(this.#modeBadge, yearCtrl, langGroup, this.#themeToggleBtn);
    this.element.append(left, center, right);

    this.#store.bus.on('sync:status', ({ mode }) => {
      this.#syncMode = mode;
      this.render();
    });
    this.#store.bus.on('almanac:reloaded', () => this.render());

    this.render();
  }

  render(): void {
    const i18n = LocalizationService.getInstance();
    this.#vaultBtn.textContent = i18n.t('topbar.vault');
    this.#todayBtn.textContent = i18n.t('topbar.today');
    this.#brandTitle.textContent = i18n.t('brand.title');
    this.#brandSub.textContent = i18n.t('brand.subtitle');

    this.#modeBadge.textContent =
      this.#syncMode === 'api' ? i18n.t('topbar.modeApi') : i18n.t('topbar.modeLocal');
    this.#modeBadge.classList.toggle('is-api', this.#syncMode === 'api');

    this.#yearPrevBtn.setAttribute('aria-label', i18n.t('topbar.prevYear'));
    this.#yearNextBtn.setAttribute('aria-label', i18n.t('topbar.nextYear'));
    this.#yearLabel.textContent = String(this.#store.year);

    const activeLocale = i18n.locale;
    for (const [loc, btn] of this.#langButtons.entries()) {
      const isActive = loc === activeLocale;
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
    }

    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    this.#themeToggleBtn.innerHTML = isDark
      ? `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-1px;margin-right:4px"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg><span>${i18n.t('topbar.themeLight')}</span>`
      : `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-1px;margin-right:4px"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg><span>${i18n.t('topbar.themeDark')}</span>`;
    this.#themeToggleBtn.setAttribute('title', i18n.t('topbar.themeToggle'));
    this.#themeToggleBtn.setAttribute('aria-label', i18n.t('topbar.themeToggle'));
  }
}
