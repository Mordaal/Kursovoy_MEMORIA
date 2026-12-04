import { LocalizationService } from '@folio12/almanac-core';

export type CursorState = 'default' | 'spine' | 'btn' | 'open' | 'hidden';

/**
 * Custom 58x58px archival ring cursor for fine pointers.
 * Driven strictly by ShelfEngine's single requestAnimationFrame loop via tick(dt).
 */
export class CursorEngine {
  readonly #el: HTMLDivElement;
  readonly #topSpan: HTMLSpanElement;
  readonly #bottomSpan: HTMLSpanElement;
  readonly #enabled: boolean;

  #targetX = -100;
  #targetY = -100;
  #currX = -100;
  #currY = -100;
  #hasMoved = false;
  #state: CursorState = 'default';

  constructor(root: HTMLElement) {
    this.#enabled =
      typeof window !== 'undefined' &&
      window.matchMedia('(pointer: fine)').matches &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.#el = document.createElement('div');
    this.#el.className = 'custom-cursor';
    this.#el.setAttribute('aria-hidden', 'true');

    const dot = document.createElement('span');
    dot.className = 'cursor-dot';

    const label = document.createElement('span');
    label.className = 'cursor-label';
    this.#topSpan = document.createElement('span');
    this.#bottomSpan = document.createElement('span');
    label.append(this.#topSpan, this.#bottomSpan);

    this.#el.append(dot, label);
    root.appendChild(this.#el);

    this.updateLocale();

    if (!this.#enabled) {
      this.#el.style.display = 'none';
      return;
    }

    window.addEventListener('pointermove', this.#onPointerMove, { passive: true });
    document.addEventListener('pointerleave', this.#onPointerLeave);
  }

  get isEnabled(): boolean {
    return this.#enabled;
  }

  updateLocale(): void {
    const i18n = LocalizationService.getInstance();
    this.#topSpan.textContent = i18n.t('shelf.cursorOpenTop');
    this.#bottomSpan.textContent = i18n.t('shelf.cursorOpenBottom');
  }

  setState(next: CursorState): void {
    if (!this.#enabled || this.#state === next) return;
    this.#state = next;
    this.#el.classList.remove('spine', 'btn', 'open', 'is-hidden');
    if (next === 'spine') this.#el.classList.add('spine');
    else if (next === 'btn') this.#el.classList.add('btn');
    else if (next === 'open') this.#el.classList.add('open');
    else if (next === 'hidden') this.#el.classList.add('is-hidden');
  }

  tick(dt: number): void {
    if (!this.#enabled || !this.#hasMoved) return;
    const alpha = 1 - Math.exp(-16 * dt);
    this.#currX += (this.#targetX - this.#currX) * alpha;
    this.#currY += (this.#targetY - this.#currY) * alpha;
    this.#el.style.transform = `translate3d(${this.#currX.toFixed(2)}px, ${this.#currY.toFixed(2)}px, 0)`;
  }

  #onPointerMove = (e: PointerEvent): void => {
    this.#targetX = e.clientX;
    this.#targetY = e.clientY;
    if (!this.#hasMoved) {
      this.#currX = e.clientX;
      this.#currY = e.clientY;
      this.#hasMoved = true;
      this.#el.classList.add('is-ready');
    }

    const target = e.target as HTMLElement | null;
    if (!target) {
      this.setState('default');
      return;
    }

    if (target.closest('input, textarea, select')) {
      this.setState('hidden');
      return;
    }
    if (target.closest('.play-ring') || target.closest('.book.is-active .cv')) {
      this.setState('open');
      return;
    }
    if (target.closest('button, a, [role="button"], .page-cell, .swatch-btn')) {
      this.setState('btn');
      return;
    }
    if (target.closest('.book .sp')) {
      this.setState('spine');
      return;
    }
    this.setState('default');
  };

  #onPointerLeave = (): void => {
    this.setState('hidden');
  };

  destroy(): void {
    window.removeEventListener('pointermove', this.#onPointerMove);
    document.removeEventListener('pointerleave', this.#onPointerLeave);
    this.#el.remove();
  }
}
