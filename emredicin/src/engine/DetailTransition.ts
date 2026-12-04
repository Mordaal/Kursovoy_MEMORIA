/**
 * Drives the WAAPI paper-sheet dialog expansion (1050ms open / 850ms close)
 * and the 7-blob SVG ink-blot mask expansion synced to ShelfEngine's single rAF loop.
 * Strictly zero CSS @keyframes and zero opacity fades.
 */

export interface InkBlobSpec {
  readonly cx: number;
  readonly cy: number;
  readonly delayMs: number;
}

export const INK_BLOBS: readonly InkBlobSpec[] = [
  { cx: 150, cy: 330, delayMs: 0 },
  { cx: 340, cy: 600, delayMs: 120 },
  { cx: 250, cy: 120, delayMs: 220 },
  { cx: 90, cy: 760, delayMs: 300 },
  { cx: 400, cy: 250, delayMs: 360 },
  { cx: 260, cy: 860, delayMs: 420 },
  { cx: 230, cy: 470, delayMs: 180 },
] as const;

const INK_START_DELAY_MS = 220;
const INK_DURATION_MS = 750;
const INK_MAX_RADIUS = 720;

export class DetailTransition {
  #inkCircles: SVGCircleElement[] = [];
  #inkStartTime: number | null = null;
  #inkDone = true;
  #activeAnim: Animation | null = null;

  get prefersReducedMotion(): boolean {
    return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  registerInkCircles(circles: SVGCircleElement[]): void {
    this.#inkCircles = circles;
  }

  resetInkCircles(): void {
    for (const circle of this.#inkCircles) {
      circle.setAttribute('r', '0');
    }
    this.#inkStartTime = null;
    this.#inkDone = true;
  }

  startInkReveal(): void {
    if (this.prefersReducedMotion) {
      for (const circle of this.#inkCircles) {
        circle.setAttribute('r', String(INK_MAX_RADIUS));
      }
      this.#inkStartTime = null;
      this.#inkDone = true;
      return;
    }
    for (const circle of this.#inkCircles) {
      circle.setAttribute('r', '0');
    }
    this.#inkStartTime = performance.now();
    this.#inkDone = false;
  }

  /**
   * Called each frame from ShelfEngine's single requestAnimationFrame loop.
   */
  tickInkBlot(now: number): void {
    if (this.#inkDone || this.#inkStartTime === null || this.#inkCircles.length === 0) return;

    const elapsed = now - this.#inkStartTime;
    let allFinished = true;

    for (let i = 0; i < this.#inkCircles.length; i++) {
      const spec = INK_BLOBS[i];
      if (!spec) continue;
      const localElapsed = elapsed - INK_START_DELAY_MS - spec.delayMs;
      if (localElapsed <= 0) {
        this.#inkCircles[i].setAttribute('r', '0');
        allFinished = false;
        continue;
      }
      const p = Math.min(1, localElapsed / INK_DURATION_MS);
      const eased = 1 - Math.pow(1 - p, 3);
      const radius = eased * INK_MAX_RADIUS;
      this.#inkCircles[i].setAttribute('r', radius.toFixed(1));
      if (p < 1) allFinished = false;
    }

    if (allFinished) {
      this.#inkDone = true;
    }
  }

  async openDialog(dialogEl: HTMLElement, sourceRect: DOMRect | null): Promise<void> {
    this.#activeAnim?.cancel();
    dialogEl.classList.add('is-open');
    dialogEl.removeAttribute('hidden');

    if (this.prefersReducedMotion || !sourceRect || sourceRect.width < 10) {
      dialogEl.style.clipPath = 'inset(0px 0px 0px 0px round 0px)';
      dialogEl.style.transform = 'rotate(0deg)';
      this.startInkReveal();
      return;
    }

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const top = Math.max(0, Math.round(sourceRect.top));
    const left = Math.max(0, Math.round(sourceRect.left));
    const right = Math.max(0, Math.round(vw - sourceRect.right));
    const bottom = Math.max(0, Math.round(vh - sourceRect.bottom));

    const fromClip = `inset(${top}px ${right}px ${bottom}px ${left}px round 3px)`;
    const toClip = 'inset(0px 0px 0px 0px round 0px)';

    this.startInkReveal();

    // Staggered masked header/control rises
    const masks = Array.from(dialogEl.querySelectorAll<HTMLElement>('.detail-reveal-inner'));
    masks.forEach((node, idx) => {
      node.animate(
        [{ transform: 'translateY(110%)' }, { transform: 'translateY(0%)' }],
        {
          duration: 520,
          delay: 240 + idx * 45,
          easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
          fill: 'backwards',
        }
      );
    });

    const anim = dialogEl.animate(
      [
        { clipPath: fromClip, transform: 'rotate(-4.5deg)' },
        { clipPath: toClip, transform: 'rotate(0deg)' },
      ],
      {
        duration: 680,
        easing: 'cubic-bezier(0.76, 0, 0.18, 1)',
        fill: 'both',
      }
    );
    this.#activeAnim = anim;

    try {
      await anim.finished;
    } catch {
      // Cancelled by immediate close
    } finally {
      dialogEl.style.clipPath = toClip;
      dialogEl.style.transform = 'rotate(0deg)';
      if (this.#activeAnim === anim) {
        anim.cancel();
        this.#activeAnim = null;
      }
    }
  }

  async closeDialog(dialogEl: HTMLElement, targetRect: DOMRect | null): Promise<void> {
    this.#activeAnim?.cancel();

    if (this.prefersReducedMotion || !targetRect || targetRect.width < 10) {
      dialogEl.classList.remove('is-open');
      dialogEl.setAttribute('hidden', '');
      this.resetInkCircles();
      return;
    }

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const top = Math.max(0, Math.round(targetRect.top));
    const left = Math.max(0, Math.round(targetRect.left));
    const right = Math.max(0, Math.round(vw - targetRect.right));
    const bottom = Math.max(0, Math.round(vh - targetRect.bottom));

    const toClip = `inset(${top}px ${right}px ${bottom}px ${left}px round 3px)`;

    const anim = dialogEl.animate(
      [
        { clipPath: 'inset(0px 0px 0px 0px round 0px)', transform: 'rotate(0deg)' },
        { clipPath: toClip, transform: 'rotate(-4.5deg)' },
      ],
      {
        duration: 520,
        easing: 'cubic-bezier(0.76, 0, 0.18, 1)',
        fill: 'both',
      }
    );
    this.#activeAnim = anim;

    try {
      await anim.finished;
    } catch {
      // Cancelled
    } finally {
      dialogEl.classList.remove('is-open');
      dialogEl.setAttribute('hidden', '');
      dialogEl.style.clipPath = '';
      dialogEl.style.transform = '';
      this.resetInkCircles();
      if (this.#activeAnim === anim) {
        anim.cancel();
        this.#activeAnim = null;
      }
    }
  }
}
