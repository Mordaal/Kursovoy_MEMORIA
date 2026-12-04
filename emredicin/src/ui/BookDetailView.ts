import {
  ARCHIVAL_SWATCHES,
  HEX_COLOR_REGEX,
  LocalizationService,
  MONTHS_METADATA,
  PAGES_PER_BOOK,
  TextProcessor,
} from '@folio12/almanac-core';
import { AlmanacStore } from '../state/AlmanacStore';
import { DetailTransition, INK_BLOBS } from '../engine/DetailTransition';
import { ReminderScheduler } from '../engine/ReminderScheduler';
import { getBookArt } from '../resources/BookArtGenerator';

type PageFilterMode = 'all' | 'written' | 'reminders' | `color:${string}`;

export interface BookDetailCallbacks {
  onCloseRequest: () => void;
  onOpenVaultWithTag: (tag: string) => void;
}

/**
 * Full-screen 30-page book spread dialog with ink-blot cover plate, color-filtered 30-page ledger,
 * physical hanging bookmark ribbon, reminder controls, and live RegExp intelligence bar.
 */
export class BookDetailView {
  readonly element: HTMLElement;
  readonly #store: AlmanacStore;
  readonly #transition: DetailTransition;
  readonly #scheduler: ReminderScheduler;
  readonly #callbacks: BookDetailCallbacks;

  #isOpen = false;
  #monthIndex = 0;
  #pageNumber = 1;
  #filterMode: PageFilterMode = 'all';
  #saveTimer: number | null = null;
  #selectedColor = '#1F3FB0';

  // DOM references
  readonly #closeBtn: HTMLButtonElement;
  readonly #headerMonthStamp: HTMLSpanElement;
  readonly #coverSvg: SVGSVGElement;
  readonly #coverArtGroup: SVGGElement;
  readonly #monthTitleEl: HTMLHeadingElement;
  readonly #monthMotifEl: HTMLParagraphElement;
  readonly #monthCountersEl: HTMLDivElement;
  readonly #filterBarEl: HTMLDivElement;
  readonly #pageGridEl: HTMLDivElement;

  readonly #sheetEl: HTMLElement;
  readonly #hangingRibbon: HTMLDivElement;
  readonly #ribbonLabel: HTMLSpanElement;
  readonly #pageHeadingMask: HTMLDivElement;
  readonly #pageDateEl: HTMLDivElement;
  readonly #prevPageBtn: HTMLButtonElement;
  readonly #nextPageBtn: HTMLButtonElement;
  readonly #undoBtn: HTMLButtonElement;
  readonly #redoBtn: HTMLButtonElement;

  readonly #bmToggleBtn: HTMLButtonElement;
  readonly #bmControlsWrap: HTMLDivElement;
  readonly #swatchRow: HTMLDivElement;
  readonly #colorInput: HTMLInputElement;
  readonly #colorHexReadout: HTMLSpanElement;
  readonly #bmLabelInput: HTMLInputElement;
  readonly #bmTimeInput: HTMLInputElement;
  readonly #bmArmBtn: HTMLButtonElement;
  readonly #desktopAlertBtn: HTMLButtonElement;
  readonly #testAlertBtn: HTMLButtonElement;

  readonly #titleInput: HTMLInputElement;
  readonly #bodyTextarea: HTMLTextAreaElement;
  readonly #intelBar: HTMLDivElement;
  readonly #editorFooter: HTMLDivElement;

  constructor(
    store: AlmanacStore,
    transition: DetailTransition,
    scheduler: ReminderScheduler,
    callbacks: BookDetailCallbacks
  ) {
    this.#store = store;
    this.#transition = transition;
    this.#scheduler = scheduler;
    this.#callbacks = callbacks;

    this.element = document.createElement('section');
    this.element.className = 'detail';
    this.element.setAttribute('role', 'dialog');
    this.element.setAttribute('aria-modal', 'true');
    this.element.setAttribute('aria-labelledby', 'detail-month-heading');
    this.element.setAttribute('hidden', '');

    // Top bar inside dialog
    const header = document.createElement('div');
    header.className = 'detail-topbar';

    const stampMask = document.createElement('div');
    stampMask.className = 'reveal-mask';
    this.#headerMonthStamp = document.createElement('span');
    this.#headerMonthStamp.className = 'lbl detail-reveal-inner detail-stamp';
    stampMask.appendChild(this.#headerMonthStamp);

    const closeMask = document.createElement('div');
    closeMask.className = 'reveal-mask';
    this.#closeBtn = document.createElement('button');
    this.#closeBtn.type = 'button';
    this.#closeBtn.className = 'lbl box btn-action detail-reveal-inner';
    this.#closeBtn.addEventListener('click', () => {
      this.#flushPendingSave();
      this.#callbacks.onCloseRequest();
    });
    closeMask.appendChild(this.#closeBtn);

    header.append(stampMask, closeMask);

    // Two-column spread
    const spread = document.createElement('div');
    spread.className = 'detail-spread';

    // === LEFT COLUMN ===
    const leftCol = document.createElement('div');
    leftCol.className = 'detail-left';

    // Compact cover plate + header info
    const plateHeader = document.createElement('div');
    plateHeader.className = 'plate-header';

    const plateWrap = document.createElement('div');
    plateWrap.className = 'cover-plate-wrap';

    const { svg, artGroup, circles } = this.#createInkMaskSvg();
    this.#coverSvg = svg;
    this.#coverArtGroup = artGroup;
    this.#transition.registerInkCircles(circles);
    plateWrap.appendChild(this.#coverSvg);

    const plateMeta = document.createElement('div');
    plateMeta.className = 'plate-meta';

    const titleMask = document.createElement('div');
    titleMask.className = 'reveal-mask';
    this.#monthTitleEl = document.createElement('h2');
    this.#monthTitleEl.id = 'detail-month-heading';
    this.#monthTitleEl.className = 'detail-month-title detail-reveal-inner';
    titleMask.appendChild(this.#monthTitleEl);

    const motifMask = document.createElement('div');
    motifMask.className = 'reveal-mask';
    this.#monthMotifEl = document.createElement('p');
    this.#monthMotifEl.className = 'lbl detail-motif detail-reveal-inner';
    motifMask.appendChild(this.#monthMotifEl);

    this.#monthCountersEl = document.createElement('div');
    this.#monthCountersEl.className = 'detail-counters';

    plateMeta.append(titleMask, motifMask, this.#monthCountersEl);
    plateHeader.append(plateWrap, plateMeta);

    // Bookmark Color Filter Bar
    this.#filterBarEl = document.createElement('div');
    this.#filterBarEl.className = 'filter-bar';
    this.#filterBarEl.setAttribute('role', 'toolbar');

    // 30-Page Grid
    this.#pageGridEl = document.createElement('div');
    this.#pageGridEl.className = 'page-grid';
    this.#pageGridEl.setAttribute('role', 'listbox');

    leftCol.append(plateHeader, this.#filterBarEl, this.#pageGridEl);

    // === RIGHT COLUMN (Page Sheet) ===
    this.#sheetEl = document.createElement('article');
    this.#sheetEl.className = 'page-sheet';

    // Physical Hanging Bookmark Ribbon
    this.#hangingRibbon = document.createElement('div');
    this.#hangingRibbon.className = 'hanging-ribbon';
    this.#hangingRibbon.setAttribute('aria-hidden', 'true');
    this.#ribbonLabel = document.createElement('span');
    this.#ribbonLabel.className = 'hanging-ribbon-text';
    this.#hangingRibbon.appendChild(this.#ribbonLabel);

    // Page Toolbar
    const pageToolbar = document.createElement('div');
    pageToolbar.className = 'page-toolbar';

    const pageHeadGroup = document.createElement('div');
    pageHeadGroup.className = 'page-head-group';

    this.#pageHeadingMask = document.createElement('div');
    this.#pageHeadingMask.className = 'page-heading-mask';

    this.#pageDateEl = document.createElement('div');
    this.#pageDateEl.className = 'page-date';
    pageHeadGroup.append(this.#pageHeadingMask, this.#pageDateEl);

    const pageActions = document.createElement('div');
    pageActions.className = 'page-actions';

    const navGroup = document.createElement('div');
    navGroup.className = 'seg-group';
    this.#prevPageBtn = document.createElement('button');
    this.#prevPageBtn.type = 'button';
    this.#prevPageBtn.className = 'lbl box seg-btn';
    this.#prevPageBtn.textContent = '←';
    this.#prevPageBtn.addEventListener('click', () => this.stepPage(-1));

    this.#nextPageBtn = document.createElement('button');
    this.#nextPageBtn.type = 'button';
    this.#nextPageBtn.className = 'lbl box seg-btn';
    this.#nextPageBtn.textContent = '→';
    this.#nextPageBtn.addEventListener('click', () => this.stepPage(1));
    navGroup.append(this.#prevPageBtn, this.#nextPageBtn);

    const histGroup = document.createElement('div');
    histGroup.className = 'seg-group';
    this.#undoBtn = document.createElement('button');
    this.#undoBtn.type = 'button';
    this.#undoBtn.className = 'lbl box seg-btn';
    this.#undoBtn.addEventListener('click', () => {
      this.#flushPendingSave();
      this.#store.undo();
      this.#renderAll();
    });

    this.#redoBtn = document.createElement('button');
    this.#redoBtn.type = 'button';
    this.#redoBtn.className = 'lbl box seg-btn';
    this.#redoBtn.addEventListener('click', () => {
      this.#flushPendingSave();
      this.#store.redo();
      this.#renderAll();
    });
    histGroup.append(this.#undoBtn, this.#redoBtn);

    pageActions.append(navGroup, histGroup);
    pageToolbar.append(pageHeadGroup, pageActions);

    // Bookmark & Reminder Customization Deck
    const bmStrip = document.createElement('div');
    bmStrip.className = 'bookmark-strip';

    const bmTopRow = document.createElement('div');
    bmTopRow.className = 'bm-top-row';

    this.#bmToggleBtn = document.createElement('button');
    this.#bmToggleBtn.type = 'button';
    this.#bmToggleBtn.className = 'lbl box btn-primary-toggle bm-toggle-main-btn';
    this.#bmToggleBtn.addEventListener('click', () => this.toggleBookmarkOnCurrentPage());

    const swatchWrapper = document.createElement('div');
    swatchWrapper.className = 'bm-swatches-group';

    this.#swatchRow = document.createElement('div');
    this.#swatchRow.className = 'swatch-row';

    for (const sw of ARCHIVAL_SWATCHES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'swatch-btn';
      btn.style.backgroundColor = sw.hex;
      btn.dataset.hex = sw.hex;
      btn.title = `${sw.name} (${sw.hex})`;
      btn.setAttribute('aria-label', `${sw.name} ${sw.hex}`);
      btn.addEventListener('click', () => this.#applyBookmarkColor(sw.hex));
      this.#swatchRow.appendChild(btn);
    }

    const customPickerWrap = document.createElement('label');
    customPickerWrap.className = 'custom-color-wrap';
    this.#colorInput = document.createElement('input');
    this.#colorInput.type = 'color';
    this.#colorInput.className = 'custom-color-input';
    this.#colorInput.value = this.#selectedColor;
    this.#colorInput.addEventListener('input', () => {
      const val = this.#colorInput.value.toUpperCase();
      if (HEX_COLOR_REGEX.test(val)) {
        this.#applyBookmarkColor(val);
      }
    });
    this.#colorHexReadout = document.createElement('span');
    this.#colorHexReadout.className = 'mono hex-readout';
    this.#colorHexReadout.textContent = this.#selectedColor;
    customPickerWrap.append(this.#colorInput, this.#colorHexReadout);
    swatchWrapper.append(this.#swatchRow, customPickerWrap);

    bmTopRow.append(this.#bmToggleBtn, swatchWrapper);

    this.#bmControlsWrap = document.createElement('div');
    this.#bmControlsWrap.className = 'bm-controls-row';

    const labelWrap = document.createElement('div');
    labelWrap.className = 'bm-field bm-label-field';
    const labelIcon = document.createElement('span');
    labelIcon.className = 'bm-field-icon';
    labelIcon.innerHTML = '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M2 2h5l7 7-5 5-7-7V2z"/><circle cx="5" cy="5" r="1.2" fill="currentColor"/></svg>';
    this.#bmLabelInput = document.createElement('input');
    this.#bmLabelInput.type = 'text';
    this.#bmLabelInput.maxLength = 80;
    this.#bmLabelInput.className = 'editorial-input bm-label-input';
    this.#bmLabelInput.addEventListener('change', () => this.#commitBookmarkMeta());
    labelWrap.append(labelIcon, this.#bmLabelInput);

    const timeWrap = document.createElement('div');
    timeWrap.className = 'bm-field bm-time-field';
    const timeIcon = document.createElement('span');
    timeIcon.className = 'bm-field-icon';
    timeIcon.innerHTML = '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="8" cy="8" r="6"/><path d="M8 4.5V8l2.5 1.5"/></svg>';
    this.#bmTimeInput = document.createElement('input');
    this.#bmTimeInput.type = 'time';
    this.#bmTimeInput.className = 'editorial-input bm-time-input';
    this.#bmTimeInput.addEventListener('change', () => this.#commitBookmarkMeta());
    timeWrap.append(timeIcon, this.#bmTimeInput);

    this.#bmArmBtn = document.createElement('button');
    this.#bmArmBtn.type = 'button';
    this.#bmArmBtn.className = 'lbl box btn-action bm-arm-btn';
    this.#bmArmBtn.addEventListener('click', () => this.#toggleReminderArmed());

    this.#testAlertBtn = document.createElement('button');
    this.#testAlertBtn.type = 'button';
    this.#testAlertBtn.className = 'lbl box btn-action btn-test-alert';
    this.#testAlertBtn.addEventListener('click', () => {
      this.#flushPendingSave();
      this.#scheduler.triggerTestAlert(this.#monthIndex, this.#pageNumber);
    });

    this.#desktopAlertBtn = document.createElement('button');
    this.#desktopAlertBtn.type = 'button';
    this.#desktopAlertBtn.className = 'lbl box btn-action bm-alert-perm-btn';
    this.#desktopAlertBtn.addEventListener('click', async () => {
      await this.#scheduler.requestNotificationPermission();
      this.#renderBookmarkStrip();
    });

    this.#bmControlsWrap.append(
      labelWrap,
      timeWrap,
      this.#bmArmBtn,
      this.#testAlertBtn,
      this.#desktopAlertBtn
    );

    bmStrip.append(bmTopRow, this.#bmControlsWrap);

    // Smart Note Editor
    const editorWrap = document.createElement('div');
    editorWrap.className = 'note-editor-wrap';

    this.#titleInput = document.createElement('input');
    this.#titleInput.type = 'text';
    this.#titleInput.maxLength = 240;
    this.#titleInput.className = 'note-title-input';
    this.#titleInput.addEventListener('input', () => this.#scheduleNoteSave());
    this.#titleInput.addEventListener('blur', () => this.#flushPendingSave());

    this.#bodyTextarea = document.createElement('textarea');
    this.#bodyTextarea.className = 'note-body-textarea';
    this.#bodyTextarea.rows = 10;
    let intelRafId: number | null = null;
    this.#bodyTextarea.addEventListener('input', () => {
      if (intelRafId !== null) cancelAnimationFrame(intelRafId);
      intelRafId = requestAnimationFrame(() => {
        intelRafId = null;
        this.#renderIntelligenceBar(this.#bodyTextarea.value);
      });
      this.#scheduleNoteSave();
    });
    this.#bodyTextarea.addEventListener('blur', () => this.#flushPendingSave());

    this.#intelBar = document.createElement('div');
    this.#intelBar.className = 'intel-bar';

    this.#editorFooter = document.createElement('div');
    this.#editorFooter.className = 'editor-footer';

    editorWrap.append(this.#titleInput, this.#bodyTextarea, this.#intelBar, this.#editorFooter);

    this.#sheetEl.append(this.#hangingRibbon, pageToolbar, bmStrip, editorWrap);
    spread.append(leftCol, this.#sheetEl);
    this.element.append(header, spread);

    // Store subscriptions
    this.#store.bus.on('history:changed', () => this.#renderHistoryButtons());
    this.#store.bus.on('almanac:reloaded', () => {
      if (this.#isOpen) this.#renderAll();
    });
  }

  get isOpen(): boolean {
    return this.#isOpen;
  }

  get currentMonthIndex(): number {
    return this.#monthIndex;
  }

  get currentPageNumber(): number {
    return this.#pageNumber;
  }

  async open(monthIndex: number, pageNumber: number, sourceRect: DOMRect | null): Promise<void> {
    this.#monthIndex = ((monthIndex % 12) + 12) % 12;
    this.#pageNumber = Math.max(1, Math.min(PAGES_PER_BOOK, pageNumber));
    this.#filterMode = 'all';
    this.#isOpen = true;
    this.#renderAll();
    await this.#transition.openDialog(this.element, sourceRect);
  }

  async close(targetRect: DOMRect | null): Promise<void> {
    if (!this.#isOpen) return;
    this.#flushPendingSave();
    this.#isOpen = false;
    await this.#transition.closeDialog(this.element, targetRect);
  }

  selectPage(pageNumber: number, animateDir: number = 0): void {
    this.#flushPendingSave();
    const clamped = Math.max(1, Math.min(PAGES_PER_BOOK, pageNumber));
    if (clamped === this.#pageNumber && animateDir !== 0) return;
    this.#pageNumber = clamped;
    this.#renderPageGrid();
    this.#renderActivePage(animateDir);
  }

  stepPage(delta: number): void {
    const next = this.#pageNumber + delta;
    if (next < 1 || next > PAGES_PER_BOOK) return;
    this.selectPage(next, delta);
  }

  toggleBookmarkOnCurrentPage(): void {
    this.#flushPendingSave();
    const page = this.#store.getPage(this.#monthIndex, this.#pageNumber);
    if (page.bookmark) {
      this.#store.removeBookmark(this.#monthIndex, this.#pageNumber);
    } else {
      const parsed = TextProcessor.parse(page.note.body);
      const firstTime = parsed.times[0] ?? null;
      this.#store.setBookmark(this.#monthIndex, this.#pageNumber, {
        colorHex: this.#selectedColor,
        label: page.note.title.trim().slice(0, 28),
        reminderHour: firstTime ? firstTime.hour : null,
        reminderMinute: firstTime ? firstTime.minute : null,
        armed: firstTime !== null,
      });
    }
    this.#renderAll();
  }

  updateLocale(): void {
    if (this.#isOpen) {
      this.#renderAll();
    }
  }

  #createInkMaskSvg(): {
    svg: SVGSVGElement;
    artGroup: SVGGElement;
    circles: SVGCircleElement[];
  } {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 474 900');
    svg.setAttribute('class', 'cover-plate-svg');
    svg.setAttribute('aria-hidden', 'true');

    const defs = document.createElementNS(ns, 'defs');

    // Ink displacement filter
    const filter = document.createElementNS(ns, 'filter');
    filter.setAttribute('id', 'ink-filter');
    filter.setAttribute('x', '-25%');
    filter.setAttribute('y', '-25%');
    filter.setAttribute('width', '150%');
    filter.setAttribute('height', '150%');

    const turb = document.createElementNS(ns, 'feTurbulence');
    turb.setAttribute('type', 'fractalNoise');
    turb.setAttribute('baseFrequency', '0.011');
    turb.setAttribute('numOctaves', '3');
    turb.setAttribute('seed', '7');
    turb.setAttribute('result', 'noise');

    const disp = document.createElementNS(ns, 'feDisplacementMap');
    disp.setAttribute('in', 'SourceGraphic');
    disp.setAttribute('in2', 'noise');
    disp.setAttribute('scale', '120');
    disp.setAttribute('xChannelSelector', 'R');
    disp.setAttribute('yChannelSelector', 'G');

    filter.append(turb, disp);

    // 7-blob SVG ink mask
    const mask = document.createElementNS(ns, 'mask');
    mask.setAttribute('id', 'ink-mask');
    mask.setAttribute('maskUnits', 'userSpaceOnUse');
    mask.setAttribute('x', '-200');
    mask.setAttribute('y', '-200');
    mask.setAttribute('width', '874');
    mask.setAttribute('height', '1300');

    const maskGroup = document.createElementNS(ns, 'g');
    maskGroup.setAttribute('filter', 'url(#ink-filter)');

    const circles: SVGCircleElement[] = [];
    for (const spec of INK_BLOBS) {
      const c = document.createElementNS(ns, 'circle');
      c.setAttribute('cx', String(spec.cx));
      c.setAttribute('cy', String(spec.cy));
      c.setAttribute('r', '0');
      c.setAttribute('fill', '#FFFFFF');
      maskGroup.appendChild(c);
      circles.push(c);
    }

    mask.appendChild(maskGroup);
    defs.append(filter, mask);

    const artGroup = document.createElementNS(ns, 'g');
    artGroup.setAttribute('mask', 'url(#ink-mask)');

    svg.append(defs, artGroup);
    return { svg, artGroup, circles };
  }

  #renderAll(): void {
    const i18n = LocalizationService.getInstance();
    const meta = MONTHS_METADATA[this.#monthIndex];
    const book = this.#store.getBook(this.#monthIndex);
    const art = getBookArt(this.#monthIndex, i18n.locale, this.#store.year);

    this.#closeBtn.textContent = i18n.t('detail.close');
    this.#headerMonthStamp.textContent = `VOL. ${meta.roman} · ${meta.names[i18n.locale].toUpperCase()} · ${this.#store.year}`;
    this.#coverArtGroup.innerHTML = art.coverSvgInner;

    this.#monthTitleEl.textContent = meta.names[i18n.locale];
    this.#monthMotifEl.textContent = `${meta.quarter} / ${i18n.t(meta.motifKey)}`;

    this.#monthCountersEl.textContent = '';
    const pagesSpan = document.createElement('span');
    pagesSpan.className = 'lbl counter-item';
    pagesSpan.textContent = i18n.t('detail.pagesCounter', {
      written: i18n.formatNumber(book.getNoteCount()),
    });
    const sep = document.createElement('span');
    sep.className = 'counter-sep';
    sep.textContent = '·';
    const bmSpan = document.createElement('span');
    bmSpan.className = 'lbl counter-item';
    bmSpan.textContent = i18n.t('detail.bookmarksCounter', {
      count: i18n.formatNumber(book.getBookmarkCount()),
    });
    this.#monthCountersEl.append(pagesSpan, sep, bmSpan);

    this.#renderFilterBar();
    this.#renderPageGrid();
    this.#renderActivePage(0);
    this.#renderHistoryButtons();
  }

  #renderFilterBar(): void {
    const i18n = LocalizationService.getInstance();
    const book = this.#store.getBook(this.#monthIndex);
    this.#filterBarEl.textContent = '';

    const modes: Array<{ key: PageFilterMode; label: string }> = [
      { key: 'all', label: i18n.t('detail.filterAll') },
      { key: 'written', label: i18n.t('detail.filterWritten') },
      { key: 'reminders', label: i18n.t('detail.filterReminders') },
    ];

    for (const m of modes) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lbl box filter-btn';
      btn.textContent = m.label;
      btn.classList.toggle('is-active', this.#filterMode === m.key);
      btn.addEventListener('click', () => {
        this.#filterMode = m.key;
        this.#renderFilterBar();
        this.#renderPageGrid();
      });
      this.#filterBarEl.appendChild(btn);
    }

    const colors = book.getDistinctBookmarkColors();
    for (const hex of colors) {
      const colorMode: PageFilterMode = `color:${hex}`;
      const dotBtn = document.createElement('button');
      dotBtn.type = 'button';
      dotBtn.className = 'color-filter-dot';
      dotBtn.style.backgroundColor = hex;
      dotBtn.title = hex;
      dotBtn.setAttribute('aria-label', `Filter ${hex}`);
      dotBtn.classList.toggle('is-active', this.#filterMode === colorMode);
      dotBtn.addEventListener('click', () => {
        this.#filterMode = this.#filterMode === colorMode ? 'all' : colorMode;
        this.#renderFilterBar();
        this.#renderPageGrid();
      });
      this.#filterBarEl.appendChild(dotBtn);
    }
  }

  #renderPageGrid(): void {
    const i18n = LocalizationService.getInstance();
    const book = this.#store.getBook(this.#monthIndex);
    this.#pageGridEl.textContent = '';

    for (const page of book.pages) {
      const passesFilter = this.#matchesFilter(page);
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'page-cell';
      cell.setAttribute('role', 'option');
      cell.setAttribute('aria-selected', String(page.pageNumber === this.#pageNumber));
      cell.classList.toggle('is-selected', page.pageNumber === this.#pageNumber);
      cell.classList.toggle('is-filtered-out', !passesFilter);
      cell.dataset.page = String(page.pageNumber);

      const num = document.createElement('span');
      num.className = 'page-cell-num';
      num.textContent = String(page.pageNumber).padStart(2, '0');

      const wdInfo = i18n.formatShortWeekday(this.#store.year, this.#monthIndex, page.pageNumber);
      const wd = document.createElement('span');
      wd.className = 'page-cell-wd';
      if (wdInfo.isExtraNote) wd.classList.add('is-extra');
      wd.textContent = wdInfo.label;

      cell.append(num, wd);

      if (page.hasContent()) {
        const dot = document.createElement('span');
        dot.className = 'page-note-dot';
        dot.setAttribute('aria-hidden', 'true');
        cell.appendChild(dot);
      }

      if (page.bookmark) {
        const corner = document.createElement('span');
        corner.className = 'page-bm-corner';
        corner.style.backgroundColor = page.bookmark.colorHex;
        corner.setAttribute('aria-hidden', 'true');
        cell.appendChild(corner);

        if (page.bookmark.armed) {
          const clock = document.createElement('span');
          clock.className = 'page-bm-clock';
          clock.innerHTML =
            '<svg viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="6" cy="6" r="4.5"/><path d="M6 3.5V6l1.8 1.2"/></svg>';
          cell.appendChild(clock);
        }
      }

      cell.addEventListener('click', () => {
        const dir = page.pageNumber >= this.#pageNumber ? 1 : -1;
        this.selectPage(page.pageNumber, dir);
      });

      this.#pageGridEl.appendChild(cell);
    }
  }

  #matchesFilter(page: ReturnType<AlmanacStore['getPage']>): boolean {
    if (this.#filterMode === 'all') return true;
    if (this.#filterMode === 'written') return page.hasContent();
    if (this.#filterMode === 'reminders') return page.bookmark !== null && page.bookmark.armed;
    if (this.#filterMode.startsWith('color:')) {
      const hex = this.#filterMode.slice(6);
      return page.bookmark?.colorHex === hex;
    }
    return true;
  }

  #renderActivePage(animateDir: number): void {
    const i18n = LocalizationService.getInstance();
    const page = this.#store.getPage(this.#monthIndex, this.#pageNumber);

    const headingText = i18n.t('detail.pageHeading', {
      page: String(this.#pageNumber).padStart(2, '0'),
    });

    this.#renderMaskedPageHeading(headingText, animateDir);
    this.#pageDateEl.textContent = i18n.formatFullDate(
      this.#store.year,
      this.#monthIndex,
      this.#pageNumber
    );

    this.#prevPageBtn.disabled = this.#pageNumber <= 1;
    this.#nextPageBtn.disabled = this.#pageNumber >= PAGES_PER_BOOK;
    this.#prevPageBtn.setAttribute('aria-label', i18n.t('detail.prevPage'));
    this.#nextPageBtn.setAttribute('aria-label', i18n.t('detail.nextPage'));

    this.#titleInput.placeholder = i18n.t('detail.titlePlaceholder');
    this.#bodyTextarea.placeholder = i18n.t('detail.bodyPlaceholder');
    this.#titleInput.value = page.note.title;
    this.#bodyTextarea.value = page.note.body;

    if (page.bookmark) {
      this.#selectedColor = page.bookmark.colorHex;
    }

    this.#renderBookmarkStrip();
    this.#renderIntelligenceBar(page.note.body);
  }

  #renderMaskedPageHeading(text: string, dir: number): void {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (dir === 0 || reduced) {
      this.#pageHeadingMask.textContent = '';
      const span = document.createElement('span');
      span.className = 'page-heading-text';
      span.textContent = text;
      this.#pageHeadingMask.appendChild(span);
      return;
    }

    const prevs = Array.from(this.#pageHeadingMask.children) as HTMLElement[];
    const incoming = document.createElement('span');
    incoming.className = 'page-heading-text';
    incoming.textContent = text;
    this.#pageHeadingMask.appendChild(incoming);

    const sign = dir >= 0 ? 1 : -1;
    for (const prev of prevs) {
      prev.classList.add('is-exiting');
      const out = prev.animate(
        [{ transform: 'translateY(0%)' }, { transform: `translateY(${-sign * 105}%)` }],
        { duration: 360, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', fill: 'forwards' }
      );
      out.onfinish = () => prev.remove();
    }
    incoming.animate(
      [{ transform: `translateY(${sign * 105}%)` }, { transform: 'translateY(0%)' }],
      { duration: 360, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', fill: 'both' }
    );
  }

  #renderBookmarkStrip(): void {
    const i18n = LocalizationService.getInstance();
    const page = this.#store.getPage(this.#monthIndex, this.#pageNumber);
    const bm = page.bookmark;

    // Physical Hanging Bookmark Ribbon (scaleY 0 <-> 1)
    if (bm) {
      this.#hangingRibbon.style.backgroundColor = bm.colorHex;
      this.#hangingRibbon.classList.add('is-attached');
      this.#ribbonLabel.textContent = String(this.#pageNumber).padStart(2, '0');
    } else {
      this.#hangingRibbon.classList.remove('is-attached');
    }

    this.#bmToggleBtn.textContent = bm
      ? i18n.t('detail.removeBookmark')
      : i18n.t('detail.addBookmark');
    this.#bmToggleBtn.classList.toggle('is-active', Boolean(bm));

    const activeHex = bm ? bm.colorHex : this.#selectedColor;
    this.#colorInput.value = activeHex;
    this.#colorInput.setAttribute('aria-label', i18n.t('detail.customColor'));
    this.#colorHexReadout.textContent = activeHex;

    for (const btn of Array.from(this.#swatchRow.querySelectorAll<HTMLButtonElement>('.swatch-btn'))) {
      btn.classList.toggle('is-active', btn.dataset.hex === activeHex);
    }

    this.#bmLabelInput.placeholder = i18n.t('detail.bookmarkLabelPlaceholder');
    this.#bmLabelInput.value = bm?.label ?? '';
    this.#bmLabelInput.disabled = !bm;

    this.#bmTimeInput.setAttribute('aria-label', i18n.t('detail.reminderTime'));
    this.#bmTimeInput.value = bm?.getFormattedTime() ?? '';
    this.#bmTimeInput.disabled = !bm;

    this.#bmArmBtn.textContent = bm?.armed ? i18n.t('detail.armed') : i18n.t('detail.silent');
    this.#bmArmBtn.classList.toggle('is-armed', Boolean(bm?.armed));
    this.#bmArmBtn.disabled = !bm;

    const perm = this.#scheduler.getNotificationPermission();
    if (perm === 'granted') {
      this.#desktopAlertBtn.textContent = i18n.t('detail.desktopAlertsOn');
      this.#desktopAlertBtn.classList.add('is-active');
    } else if (perm === 'denied') {
      this.#desktopAlertBtn.textContent = i18n.t('detail.desktopAlertsBlocked');
      this.#desktopAlertBtn.classList.remove('is-active');
    } else {
      this.#desktopAlertBtn.textContent = i18n.t('detail.enableDesktopAlerts');
      this.#desktopAlertBtn.classList.remove('is-active');
    }

    this.#testAlertBtn.textContent = i18n.t('detail.testAlert');
  }

  #renderIntelligenceBar(bodyText: string): void {
    const i18n = LocalizationService.getInstance();
    const page = this.#store.getPage(this.#monthIndex, this.#pageNumber);
    const parsed = TextProcessor.parse(bodyText);

    this.#intelBar.textContent = '';

    const hasAny =
      parsed.tags.length > 0 ||
      parsed.times.length > 0 ||
      parsed.priorities.length > 0 ||
      parsed.checklists.length > 0 ||
      parsed.urls.length > 0;

    if (!hasAny) {
      const hint = document.createElement('p');
      hint.className = 'intel-hint';
      hint.textContent = i18n.t('detail.noExtracted');
      this.#intelBar.appendChild(hint);
    } else {
      // Tags + Times + Priorities + URLs row
      const tokensRow = document.createElement('div');
      tokensRow.className = 'intel-tokens';

      for (const tag of parsed.tags) {
        const tagBtn = document.createElement('button');
        tagBtn.type = 'button';
        tagBtn.className = 'lbl box intel-tag-btn';
        tagBtn.textContent = tag;
        tagBtn.addEventListener('click', () => {
          this.#flushPendingSave();
          this.#callbacks.onOpenVaultWithTag(tag);
        });
        tokensRow.appendChild(tagBtn);
      }

      for (const t of parsed.times) {
        const timeBtn = document.createElement('button');
        timeBtn.type = 'button';
        timeBtn.className = 'lbl box intel-time-btn';
        timeBtn.textContent = i18n.t('detail.armReminderAction', { time: t.raw });
        timeBtn.addEventListener('click', () => {
          this.#flushPendingSave();
          const current = this.#store.getPage(this.#monthIndex, this.#pageNumber);
          this.#store.setBookmark(this.#monthIndex, this.#pageNumber, {
            colorHex: current.bookmark?.colorHex ?? this.#selectedColor,
            label: current.bookmark?.label || current.note.title.trim().slice(0, 28) || t.raw,
            reminderHour: t.hour,
            reminderMinute: t.minute,
            armed: true,
          });
          this.#renderAll();
        });
        tokensRow.appendChild(timeBtn);
      }

      if (parsed.highestPriority !== 'none') {
        const prioEl = document.createElement('span');
        prioEl.className = `lbl intel-prio prio-${parsed.highestPriority}`;
        prioEl.textContent = i18n.t('detail.priority', {
          level: parsed.highestPriority.toUpperCase(),
        });
        tokensRow.appendChild(prioEl);
      }

      for (const url of parsed.urls) {
        const link = document.createElement('a');
        link.className = 'lbl box intel-url-link';
        link.href = url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        try {
          link.textContent = new URL(url).hostname;
        } catch {
          link.textContent = url;
        }
        tokensRow.appendChild(link);
      }

      if (tokensRow.childElementCount > 0) {
        this.#intelBar.appendChild(tokensRow);
      }

      // Interactive Checklists
      if (parsed.checklists.length > 0) {
        const listWrap = document.createElement('div');
        listWrap.className = 'intel-checklists-wrap';
        const listHeader = document.createElement('div');
        listHeader.className = 'intel-section-title';
        const checkedCount = parsed.checklists.filter((c) => c.checked).length;
        listHeader.textContent = `${i18n.locale === 'tr' ? 'Yapılacaklar' : i18n.locale === 'ru' ? 'Задачи' : 'Tasks'} (${checkedCount}/${parsed.checklists.length})`;
        listWrap.appendChild(listHeader);

        const list = document.createElement('div');
        list.className = 'intel-checklists';
        for (const item of parsed.checklists) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'checklist-toggle-btn';
          btn.classList.toggle('is-checked', item.checked);

          const box = document.createElement('span');
          box.className = 'checklist-custom-box';
          box.innerHTML = item.checked
            ? '<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="3.5 8.5 6.5 11.5 12.5 4.5"/></svg>'
            : '';

          const txt = document.createElement('span');
          txt.className = 'checklist-text';
          txt.textContent = item.text;

          btn.append(box, txt);
          btn.addEventListener('click', () => {
            this.#flushPendingSave();
            this.#store.toggleChecklist(this.#monthIndex, this.#pageNumber, item.lineIndex);
            this.#renderActivePage(0);
            this.#renderPageGrid();
          });
          list.appendChild(btn);
        }
        listWrap.appendChild(list);
        this.#intelBar.appendChild(listWrap);
      }
    }

    // Footer counters (Intl.NumberFormat & Intl.RelativeTimeFormat)
    this.#editorFooter.textContent = '';
    const wc = document.createElement('span');
    wc.className = 'lbl footer-metric';
    wc.textContent = i18n.t('detail.wordsChars', {
      words: i18n.formatNumber(parsed.wordCount),
      chars: i18n.formatNumber(parsed.charCount),
    });

    const rel = document.createElement('span');
    rel.className = 'lbl footer-metric';
    rel.textContent = i18n.t('detail.savedRelative', {
      rel: i18n.formatRelativeTime(page.updatedAt),
    });

    this.#editorFooter.append(wc, rel);
  }

  #renderHistoryButtons(): void {
    const i18n = LocalizationService.getInstance();
    this.#undoBtn.textContent = i18n.t('detail.undo');
    this.#redoBtn.textContent = i18n.t('detail.redo');
    this.#undoBtn.disabled = !this.#store.commands.canUndo;
    this.#redoBtn.disabled = !this.#store.commands.canRedo;
  }

  #applyBookmarkColor(hex: string): void {
    this.#flushPendingSave();
    this.#selectedColor = hex.toUpperCase();
    const page = this.#store.getPage(this.#monthIndex, this.#pageNumber);
    this.#store.setBookmark(this.#monthIndex, this.#pageNumber, {
      colorHex: this.#selectedColor,
      label: page.bookmark?.label ?? page.note.title.trim().slice(0, 28),
      reminderHour: page.bookmark?.reminderHour ?? null,
      reminderMinute: page.bookmark?.reminderMinute ?? null,
      armed: page.bookmark?.armed ?? false,
    });
    this.#renderAll();
  }

  #commitBookmarkMeta(): void {
    const page = this.#store.getPage(this.#monthIndex, this.#pageNumber);
    if (!page.bookmark) return;

    let hour: number | null = null;
    let minute: number | null = null;
    const rawTime = this.#bmTimeInput.value;
    if (/^\d{2}:\d{2}$/.test(rawTime)) {
      hour = parseInt(rawTime.slice(0, 2), 10);
      minute = parseInt(rawTime.slice(3, 5), 10);
    }

    this.#store.setBookmark(this.#monthIndex, this.#pageNumber, {
      colorHex: page.bookmark.colorHex,
      label: this.#bmLabelInput.value.trim(),
      reminderHour: hour,
      reminderMinute: minute,
      armed: page.bookmark.armed,
    });
    this.#renderAll();
  }

  #toggleReminderArmed(): void {
    const page = this.#store.getPage(this.#monthIndex, this.#pageNumber);
    if (!page.bookmark) return;
    this.#store.setBookmark(this.#monthIndex, this.#pageNumber, {
      colorHex: page.bookmark.colorHex,
      label: page.bookmark.label,
      reminderHour: page.bookmark.reminderHour,
      reminderMinute: page.bookmark.reminderMinute,
      armed: !page.bookmark.armed,
    });
    this.#renderAll();
  }

  #scheduleNoteSave(): void {
    if (this.#saveTimer !== null) {
      window.clearTimeout(this.#saveTimer);
    }
    this.#saveTimer = window.setTimeout(() => {
      this.#flushPendingSave();
    }, 450);
  }

  #flushPendingSave(): void {
    if (this.#saveTimer !== null) {
      window.clearTimeout(this.#saveTimer);
      this.#saveTimer = null;
    }
    if (!this.#isOpen) return;
    const page = this.#store.getPage(this.#monthIndex, this.#pageNumber);
    const nextTitle = this.#titleInput.value;
    const nextBody = this.#bodyTextarea.value;
    if (page.note.title !== nextTitle || page.note.body !== nextBody) {
      this.#store.updatePageNote(this.#monthIndex, this.#pageNumber, nextTitle, nextBody);
      this.#renderPageGrid();
      this.#renderHistoryButtons();
      this.#renderFilterBar();
      // Update month counters
      const i18n = LocalizationService.getInstance();
      const book = this.#store.getBook(this.#monthIndex);
      const counters = this.#monthCountersEl.querySelectorAll('.counter-item');
      if (counters[0]) {
        counters[0].textContent = i18n.t('detail.pagesCounter', {
          written: i18n.formatNumber(book.getNoteCount()),
        });
      }
    }
  }
}
