import {
  ActiveBookmarkTab,
  BOOK_COUNT,
  BookGeometry,
  computeBookGeometry,
  computeBookPose,
  LocalizationService,
  MONTHS_METADATA,
  smoothstep,
  stepSpring,
} from '@folio12/almanac-core';
import { AlmanacStore } from '../state/AlmanacStore';
import { getBookArt } from '../resources/BookArtGenerator';
import { CursorEngine } from './CursorEngine';
import { DetailTransition } from './DetailTransition';

interface VirtualBookNode {
  readonly v: number;
  readonly monthIndex: number;
  readonly root: HTMLDivElement;
  readonly spine: HTMLDivElement;
  readonly spineImg: HTMLImageElement;
  readonly spineRibbons: HTMLDivElement;
  readonly cover: HTMLDivElement;
  readonly coverImg: HTMLImageElement;
  readonly topTabs: HTMLDivElement;
  lift: number;
  hovered: boolean;
  lastTransform?: string;
  lastZIndex?: number;
  lastSpineShade?: string;
  lastCoverShade?: string;
  lastOpenness?: string;
  lastActive?: boolean;
  lastVisible?: boolean;
}

export interface ShelfCallbacks {
  onActiveMonthChange: (monthIndex: number, direction: number) => void;
  onOpenActiveBook: (monthIndex: number, coverRect: DOMRect | null) => void;
}

/**
 * Single requestAnimationFrame master engine driving:
 * - 36 virtual 3D books (3 x 12 copies) with F(r)/B(r) spring layout, culling, hover lift, cover tilt
 * - Physical protruding colored bookmark tabs on top edges + spine color pips
 * - Floating 42x42px cobalt play/open ring
 * - CursorEngine smoothing + DetailTransition 7-blob SVG ink-blot expansion
 */
export class ShelfEngine {
  readonly #stageEl: HTMLElement;
  readonly #probeEl: HTMLDivElement;
  readonly #playRingBtn: HTMLButtonElement;
  readonly #store: AlmanacStore;
  readonly #cursor: CursorEngine;
  readonly #transition: DetailTransition;
  readonly #callbacks: ShelfCallbacks;

  readonly #nodes: VirtualBookNode[] = [];

  #geom: BookGeometry = computeBookGeometry(380);
  #viewportW = 1440;
  #stageCenterY = 450;

  #s: number;
  #T: number;
  #activeMonth: number;

  #tiltX = 0;
  #tiltY = 0;
  #mx = 720;
  #my = 450;
  #pointerInside = false;

  #dragging = false;
  #dragStartX = 0;
  #dragStartT = 0;
  #dragMoved = false;

  #isDialogOpen = false;
  #isVaultOpen = false;
  #rafId = 0;
  #lastTime = 0;

  constructor(
    stageEl: HTMLElement,
    playRingBtn: HTMLButtonElement,
    store: AlmanacStore,
    cursor: CursorEngine,
    transition: DetailTransition,
    initialMonth: number,
    callbacks: ShelfCallbacks
  ) {
    this.#stageEl = stageEl;
    this.#playRingBtn = playRingBtn;
    this.#store = store;
    this.#cursor = cursor;
    this.#transition = transition;
    this.#callbacks = callbacks;

    this.#activeMonth = Math.max(0, Math.min(BOOK_COUNT - 1, initialMonth));
    this.#s = this.#activeMonth;
    this.#T = this.#s;

    // Off-screen probe measuring CSS --H
    this.#probeEl = document.createElement('div');
    this.#probeEl.className = 'h-probe';
    this.#probeEl.setAttribute('aria-hidden', 'true');
    document.body.appendChild(this.#probeEl);

    this.#buildVirtualBooks();
    this.#measure();
    this.#bindEvents();
    this.refreshAllBookmarks();

    this.#lastTime = performance.now();
    this.#rafId = requestAnimationFrame(this.#loop);
  }

  get activeMonthIndex(): number {
    return this.#activeMonth;
  }

  setOverlayState(isDialogOpen: boolean, isVaultOpen: boolean): void {
    this.#isDialogOpen = isDialogOpen;
    this.#isVaultOpen = isVaultOpen;
  }

  glideBy(delta: number): void {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const target = Math.max(0, Math.min(BOOK_COUNT - 1, Math.round(this.#T) + delta));
    if (target === Math.round(this.#T) && target === this.#activeMonth) {
      return;
    }
    this.#T = target;
    if (reduced) {
      this.#s = this.#T;
    }
    this.#syncActiveMonth(delta >= 0 ? 1 : -1);
  }

  glideToMonth(targetMonth: number): void {
    const clean = Math.max(0, Math.min(BOOK_COUNT - 1, Math.round(targetMonth)));
    if (clean === Math.round(this.#T) && clean === this.#activeMonth) {
      return;
    }
    const dir = clean >= this.#activeMonth ? 1 : -1;
    this.#T = clean;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.#s = this.#T;
    }
    this.#syncActiveMonth(dir);
  }

  getActiveCoverRect(): DOMRect | null {
    let best: VirtualBookNode | null = null;
    let bestDist = Infinity;
    for (const node of this.#nodes) {
      const r = node.monthIndex - this.#s;
      const dist = Math.abs(r);
      if (dist < bestDist) {
        bestDist = dist;
        best = node;
      }
    }
    return best ? best.cover.getBoundingClientRect() : null;
  }

  refreshBookArt(): void {
    const locale = LocalizationService.getInstance().locale;
    for (const node of this.#nodes) {
      const art = getBookArt(node.monthIndex, locale, this.#store.year);
      node.spineImg.src = art.spineUri;
      node.coverImg.src = art.coverUri;
      const name = MONTHS_METADATA[node.monthIndex].names[locale];
      node.root.setAttribute('aria-label', name);
    }
  }

  refreshMonthBookmarks(monthIndex: number): void {
    const tabs = this.#store.getBook(monthIndex).getActiveBookmarkTabs();
    for (const node of this.#nodes) {
      if (node.monthIndex === monthIndex) {
        this.#renderTabsForNode(node, tabs);
      }
    }
  }

  refreshAllBookmarks(): void {
    for (let m = 0; m < BOOK_COUNT; m++) {
      this.refreshMonthBookmarks(m);
    }
  }

  #buildVirtualBooks(): void {
    const locale = LocalizationService.getInstance().locale;
    const frag = document.createDocumentFragment();

    for (let monthIndex = 0; monthIndex < BOOK_COUNT; monthIndex++) {
      const meta = MONTHS_METADATA[monthIndex];
      const art = getBookArt(monthIndex, locale, this.#store.year);

      const root = document.createElement('div');
      root.className = 'book';
      root.dataset.v = String(monthIndex);
      root.dataset.month = String(monthIndex);
      root.setAttribute('role', 'button');
      root.setAttribute('tabindex', '-1');
      root.setAttribute('aria-label', meta.names[locale]);

      // Spine face (front face in rest state)
      const spine = document.createElement('div');
      spine.className = 'face sp';
      const spineImg = document.createElement('img');
      spineImg.className = 'art-img';
      spineImg.alt = `${meta.names[locale]} spine`;
      spineImg.draggable = false;
      spineImg.src = art.spineUri;
      const spineRibbons = document.createElement('div');
      spineRibbons.className = 'spine-ribbons';
      const spineShade = document.createElement('div');
      spineShade.className = 'shade-layer';
      spine.append(spineImg, spineRibbons, spineShade);

      // Front cover face (rotated 90deg around Y along right spine hinge, faces camera when book turns -90deg)
      const cover = document.createElement('div');
      cover.className = 'face cv';
      const coverImg = document.createElement('img');
      coverImg.className = 'art-img';
      coverImg.alt = `${meta.names[locale]} cover`;
      coverImg.draggable = false;
      coverImg.src = art.coverUri;
      const coverShade = document.createElement('div');
      coverShade.className = 'shade-layer';
      cover.append(coverImg, coverShade);

      // Back cover face (opposite side of cuboid)
      const back = document.createElement('div');
      back.className = 'face bk';

      // Top paper edge block
      const topEdge = document.createElement('div');
      topEdge.className = 'face top-edge';

      // Physical protruding colored bookmark tabs above top edge
      const topTabs = document.createElement('div');
      topTabs.className = 'top-tabs';
      topTabs.setAttribute('aria-hidden', 'true');

      // Soft paper drop shadow projected behind active cover
      const shadow = document.createElement('div');
      shadow.className = 'book-shadow';
      shadow.setAttribute('aria-hidden', 'true');

      root.append(shadow, back, topEdge, spine, cover, topTabs);

      const node: VirtualBookNode = {
        v: monthIndex,
        monthIndex,
        root,
        spine,
        spineImg,
        spineRibbons,
        cover,
        coverImg,
        topTabs,
        lift: 0,
        hovered: false,
      };

      root.addEventListener('pointerenter', () => {
        node.hovered = true;
      });
      root.addEventListener('pointerleave', () => {
        node.hovered = false;
      });
      root.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (this.#dragMoved) return;
        const r = node.monthIndex - this.#s;
        if (Math.abs(r) < 0.35 && node.monthIndex === this.#activeMonth) {
          this.#callbacks.onOpenActiveBook(this.#activeMonth, node.cover.getBoundingClientRect());
        } else {
          this.glideToMonth(node.monthIndex);
        }
      });

      this.#nodes.push(node);
      frag.appendChild(root);
    }

    this.#stageEl.appendChild(frag);
  }

  #renderTabsForNode(node: VirtualBookNode, tabs: ActiveBookmarkTab[]): void {
    node.topTabs.textContent = '';
    node.spineRibbons.textContent = '';

    const visibleTabs = tabs.slice(0, 6);
    if (visibleTabs.length === 0) return;

    visibleTabs.forEach((tab, idx) => {
      // Physical protruding paper tab along cover depth (Z axis) & slightly offset across spine thickness
      const tabEl = document.createElement('div');
      tabEl.className = 'protruding-tab';
      tabEl.style.backgroundColor = tab.colorHex;
      tabEl.style.setProperty('--tab-index', String(idx));
      tabEl.style.setProperty('--tab-count', String(visibleTabs.length));
      tabEl.dataset.color = tab.colorHex;
      tabEl.dataset.page = String(tab.pageNumber);

      // Compute high-contrast ink for the micro page number printed on the tab
      tabEl.style.color = isLightHex(tab.colorHex) ? '#141414' : '#F4F2ED';

      const numSpan = document.createElement('span');
      numSpan.className = 'tab-page-num';
      numSpan.textContent = String(tab.pageNumber).padStart(2, '0');
      tabEl.appendChild(numSpan);

      node.topTabs.appendChild(tabEl);

      // Slim vertical pigment pip on the upper spine face
      const pip = document.createElement('span');
      pip.className = 'spine-pip';
      pip.style.backgroundColor = tab.colorHex;
      pip.title = tab.label || `Page ${tab.pageNumber}`;
      node.spineRibbons.appendChild(pip);
    });
  }

  #measure = (): void => {
    const H = this.#probeEl.getBoundingClientRect().height || Math.min(window.innerHeight * 0.46, window.innerWidth * 0.31);
    this.#geom = computeBookGeometry(H);
    this.#viewportW = window.innerWidth;
    const stageRect = this.#stageEl.getBoundingClientRect();
    this.#stageCenterY = stageRect.top + stageRect.height / 2;

    this.#stageEl.style.setProperty('--ws', `${this.#geom.ws.toFixed(2)}px`);
    this.#stageEl.style.setProperty('--d', `${this.#geom.d.toFixed(2)}px`);
    this.#stageEl.style.setProperty('--gap', `${this.#geom.gap.toFixed(2)}px`);
  };

  #bindEvents(): void {
    window.addEventListener('resize', this.#measure);
    window.addEventListener('pointermove', this.#onPointerMove, { passive: true });
    this.#stageEl.addEventListener('pointerdown', this.#onPointerDown);
    window.addEventListener('pointerup', this.#onPointerUp);
    this.#stageEl.addEventListener('wheel', this.#onWheel, { passive: false });

    this.#playRingBtn.addEventListener('click', () => {
      this.#callbacks.onOpenActiveBook(this.#activeMonth, this.getActiveCoverRect());
    });
  }

  #onPointerMove = (e: PointerEvent): void => {
    this.#mx = e.clientX;
    this.#my = e.clientY;
    this.#pointerInside = true;

    if (this.#dragging) {
      const dx = e.clientX - this.#dragStartX;
      if (Math.abs(dx) > 6) {
        this.#dragMoved = true;
      }
      const stepPx = Math.max(48, this.#geom.ws * 2.1);
      const rawT = this.#dragStartT - dx / stepPx;
      this.#T = Math.max(-0.35, Math.min(BOOK_COUNT - 1 + 0.35, rawT));
      this.#syncActiveMonth(dx < 0 ? 1 : -1);
    }
  };

  #onPointerDown = (e: PointerEvent): void => {
    if (this.#isDialogOpen || this.#isVaultOpen) return;
    if (e.button !== 0) return;
    this.#dragging = true;
    this.#dragMoved = false;
    this.#dragStartX = e.clientX;
    this.#dragStartT = this.#T;
  };

  #onPointerUp = (): void => {
    if (!this.#dragging) return;
    this.#dragging = false;
    const snapped = Math.max(0, Math.min(BOOK_COUNT - 1, Math.round(this.#T)));
    const dir = snapped >= this.#T ? 1 : -1;
    this.#T = snapped;
    this.#syncActiveMonth(dir);
    window.setTimeout(() => {
      this.#dragMoved = false;
    }, 30);
  };

  #wheelAccum = 0;
  #wheelTimer = 0;

  #onWheel = (e: WheelEvent): void => {
    if (this.#isDialogOpen || this.#isVaultOpen) return;
    e.preventDefault();
    const dominant = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    this.#wheelAccum += dominant;

    if (Math.abs(this.#wheelAccum) >= 24) {
      const step = this.#wheelAccum > 0 ? 1 : -1;
      this.#wheelAccum = 0;
      this.glideBy(step);
    }

    window.clearTimeout(this.#wheelTimer);
    this.#wheelTimer = window.setTimeout(() => {
      this.#wheelAccum = 0;
    }, 180);
  };

  #syncActiveMonth(direction: number): void {
    const nextMonth = Math.max(0, Math.min(BOOK_COUNT - 1, Math.round(this.#T)));
    if (nextMonth !== this.#activeMonth) {
      this.#activeMonth = nextMonth;
      this.#callbacks.onActiveMonthChange(nextMonth, direction);
    }
  }

  /**
   * Single master requestAnimationFrame loop for the entire application.
   */
  #loop = (now: number): void => {
    const rawDt = (now - this.#lastTime) / 1000;
    this.#lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    // 1. Advance shelf spring with balanced, smooth, tactile motion
    const k = this.#dragging ? 18 : 7.8;
    this.#s = stepSpring(this.#s, this.#T, k, dt);
    if (!this.#dragging && Math.abs(this.#T - this.#s) < 0.001) {
      this.#s = this.#T;
    }

    // 2. Compute smooth cover tilt toward pointer
    const W = this.#viewportW;
    const cy = this.#stageCenterY;
    const { H, d } = this.#geom;

    let targetTiltX = 0;
    let targetTiltY = 0;
    const overlaysClosed = !this.#isDialogOpen && !this.#isVaultOpen;

    if (overlaysClosed && this.#pointerInside && Math.abs(this.#T - this.#s) < 0.3) {
      const inCenterX = Math.abs(this.#mx - W / 2) <= 0.55 * d;
      const inCenterY = Math.abs(this.#my - cy) <= 0.55 * H;
      if (inCenterX && inCenterY) {
        targetTiltY = ((this.#mx - W / 2) / (0.55 * d)) * 9;
        targetTiltX = -((this.#my - cy) / (H / 2)) * 6;
      } else {
        targetTiltY = ((this.#mx - W / 2) / Math.max(1, W)) * 5;
        targetTiltX = 0;
      }
    }

    const tiltAlpha = 1 - Math.exp(-7.5 * dt);
    this.#tiltX += (targetTiltX - this.#tiltX) * tiltAlpha;
    this.#tiltY += (targetTiltY - this.#tiltY) * tiltAlpha;

    // 3. Position the 12 virtual 3D books with dirty-checked DOM caching
    if (overlaysClosed) {
      const liftAlpha = 1 - Math.exp(-11 * dt);

      for (let i = 0; i < this.#nodes.length; i++) {
        const node = this.#nodes[i];
        const r = node.monthIndex - this.#s;
        const wantsLift = node.hovered && Math.abs(r) > 0.5 ? 1 : 0;
        node.lift += (wantsLift - node.lift) * liftAlpha;
        if (Math.abs(wantsLift - node.lift) < 0.002) node.lift = wantsLift;

        const pose = computeBookPose(r, this.#geom, W, node.lift, this.#tiltX, this.#tiltY);

        if (!pose.visible) {
          if (node.lastVisible !== false) {
            node.root.style.visibility = 'hidden';
            node.lastVisible = false;
          }
          continue;
        }

        if (node.lastVisible !== true) {
          node.root.style.visibility = 'visible';
          node.lastVisible = true;
        }

        if (node.lastZIndex !== pose.zIndex) {
          node.root.style.zIndex = String(pose.zIndex);
          node.lastZIndex = pose.zIndex;
        }

        const transformStr =
          `translate3d(${pose.x.toFixed(2)}px, ${pose.y.toFixed(2)}px, ${pose.z.toFixed(2)}px) ` +
          `rotateZ(${pose.rotZ.toFixed(3)}deg) ` +
          `rotateX(${pose.rotX.toFixed(3)}deg) ` +
          `rotateY(${pose.rotY.toFixed(3)}deg)`;

        if (node.lastTransform !== transformStr) {
          node.root.style.transform = transformStr;
          node.lastTransform = transformStr;
        }

        const spineShadeStr = pose.spineShade.toFixed(3);
        if (node.lastSpineShade !== spineShadeStr) {
          node.spine.style.setProperty('--shade', spineShadeStr);
          node.lastSpineShade = spineShadeStr;
        }

        const coverShadeStr = pose.coverShade.toFixed(3);
        if (node.lastCoverShade !== coverShadeStr) {
          node.cover.style.setProperty('--shade', coverShadeStr);
          node.lastCoverShade = coverShadeStr;
        }

        const opennessStr = pose.openness.toFixed(3);
        if (node.lastOpenness !== opennessStr) {
          node.root.style.setProperty('--openness', opennessStr);
          node.lastOpenness = opennessStr;
        }

        const isActive = Math.abs(r) < 0.35;
        if (node.lastActive !== isActive) {
          node.root.classList.toggle('is-active', isActive);
          node.lastActive = isActive;
        }
      }
    }

    // 4. Floating 42x42px cobalt Play/Open Ring placement & scale
    const ringScale = overlaysClosed
      ? smoothstep(Math.max(0, 1 - Math.abs(this.#T - this.#s) * 3))
      : 0;
    const ringLeft = W / 2 - 0.5 * d - 6;
    const ringTop = cy + 0.36 * H;
    this.#playRingBtn.style.left = `${ringLeft.toFixed(1)}px`;
    this.#playRingBtn.style.top = `${ringTop.toFixed(1)}px`;
    this.#playRingBtn.style.transform = `translate(-50%, -50%) scale(${ringScale.toFixed(3)})`;
    this.#playRingBtn.style.pointerEvents = ringScale > 0.5 ? 'auto' : 'none';

    // 5. Custom ring cursor smoothing (driven inside this single rAF loop)
    this.#cursor.tick(dt);

    // 6. SVG ink-blot circle expansion (driven inside this single rAF loop)
    this.#transition.tickInkBlot(now);

    this.#rafId = requestAnimationFrame(this.#loop);
  };

  destroy(): void {
    cancelAnimationFrame(this.#rafId);
    window.removeEventListener('resize', this.#measure);
    window.removeEventListener('pointermove', this.#onPointerMove);
    this.#stageEl.removeEventListener('pointerdown', this.#onPointerDown);
    window.removeEventListener('pointerup', this.#onPointerUp);
    this.#stageEl.removeEventListener('wheel', this.#onWheel);
    this.#probeEl.remove();
  }
}

function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62;
}
