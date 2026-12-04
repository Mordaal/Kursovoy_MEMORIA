import {
  LocalizationService,
  MONTHS_METADATA,
  ReminderTriggerPayload,
} from '@folio12/almanac-core';

export interface ReminderAlertCallbacks {
  onOpenPage: (monthIndex: number, pageNumber: number) => void;
}

/**
 * Fixed top editorial paper reminder alert ribbon.
 * Slides via WAAPI translateY(-105%) <-> 0 inside an overflow:hidden wrapper (zero opacity fade).
 */
export class ReminderAlertView {
  readonly element: HTMLDivElement;
  readonly #ribbon: HTMLDivElement;
  readonly #swatchBar: HTMLSpanElement;
  readonly #kicker: HTMLSpanElement;
  readonly #summary: HTMLSpanElement;
  readonly #openBtn: HTMLButtonElement;
  readonly #dismissBtn: HTMLButtonElement;
  readonly #callbacks: ReminderAlertCallbacks;

  #currentPayload: ReminderTriggerPayload | null = null;
  #visible = false;
  #anim: Animation | null = null;

  constructor(callbacks: ReminderAlertCallbacks) {
    this.#callbacks = callbacks;

    this.element = document.createElement('div');
    this.element.className = 'alert-wrapper';
    this.element.setAttribute('aria-live', 'polite');
    this.element.setAttribute('role', 'status');

    this.#ribbon = document.createElement('div');
    this.#ribbon.className = 'alert-ribbon';
    this.#ribbon.setAttribute('hidden', '');

    this.#swatchBar = document.createElement('span');
    this.#swatchBar.className = 'alert-swatch';

    const copy = document.createElement('div');
    copy.className = 'alert-copy';
    this.#kicker = document.createElement('span');
    this.#kicker.className = 'lbl alert-kicker';
    this.#summary = document.createElement('span');
    this.#summary.className = 'alert-summary';
    copy.append(this.#kicker, this.#summary);

    const actions = document.createElement('div');
    actions.className = 'alert-actions';

    this.#openBtn = document.createElement('button');
    this.#openBtn.type = 'button';
    this.#openBtn.className = 'lbl box btn-action';
    this.#openBtn.addEventListener('click', () => {
      if (this.#currentPayload) {
        const { monthIndex, pageNumber } = this.#currentPayload;
        this.dismiss();
        this.#callbacks.onOpenPage(monthIndex, pageNumber);
      }
    });

    this.#dismissBtn = document.createElement('button');
    this.#dismissBtn.type = 'button';
    this.#dismissBtn.className = 'lbl box btn-action';
    this.#dismissBtn.addEventListener('click', () => this.dismiss());

    actions.append(this.#openBtn, this.#dismissBtn);
    this.#ribbon.append(this.#swatchBar, copy, actions);
    this.element.appendChild(this.#ribbon);
  }

  show(payload: ReminderTriggerPayload): void {
    this.#currentPayload = payload;
    this.#renderPayload();

    this.#anim?.cancel();
    this.#ribbon.removeAttribute('hidden');
    this.#visible = true;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      this.#ribbon.style.transform = 'translateY(0%)';
      return;
    }

    this.#anim = this.#ribbon.animate(
      [{ transform: 'translateY(-105%)' }, { transform: 'translateY(0%)' }],
      {
        duration: 460,
        easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
        fill: 'both',
      }
    );
  }

  dismiss(): void {
    if (!this.#visible) return;
    this.#visible = false;
    this.#anim?.cancel();

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      this.#ribbon.setAttribute('hidden', '');
      return;
    }

    this.#anim = this.#ribbon.animate(
      [{ transform: 'translateY(0%)' }, { transform: 'translateY(-105%)' }],
      {
        duration: 360,
        easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
        fill: 'forwards',
      }
    );
    this.#anim.onfinish = () => {
      if (!this.#visible) {
        this.#ribbon.setAttribute('hidden', '');
      }
    };
  }

  updateLocale(): void {
    if (this.#currentPayload) {
      this.#renderPayload();
    }
  }

  #renderPayload(): void {
    if (!this.#currentPayload) return;
    const i18n = LocalizationService.getInstance();
    const meta = MONTHS_METADATA[this.#currentPayload.monthIndex];

    this.#swatchBar.style.backgroundColor = this.#currentPayload.colorHex;
    this.#ribbon.style.borderBottomColor = this.#currentPayload.colorHex;
    this.#kicker.textContent = `${i18n.t('alert.heading')} · ${this.#currentPayload.timeStr} · ${meta.names[i18n.locale].toUpperCase()} P${String(this.#currentPayload.pageNumber).padStart(2, '0')}`;
    this.#summary.textContent = `${this.#currentPayload.label} — ${this.#currentPayload.pageTitle}`;
    this.#openBtn.textContent = i18n.t('alert.openPage');
    this.#dismissBtn.textContent = i18n.t('alert.dismiss');
  }
}
