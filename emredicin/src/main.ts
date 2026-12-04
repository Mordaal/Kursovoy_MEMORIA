import './styles/main.css';
import {
  LocalizationService,
  LoggerService,
  SupportedLocale,
} from '@folio12/almanac-core';
import enCatalog from './resources/locales/en.json';
import ruCatalog from './resources/locales/ru.json';
import trCatalog from './resources/locales/tr.json';
import { createPaperGrainLayer } from './resources/PaperGrain';
import { prewarmBookArt } from './resources/BookArtGenerator';
import { AlmanacStore } from './state/AlmanacStore';
import { CursorEngine } from './engine/CursorEngine';
import { DetailTransition } from './engine/DetailTransition';
import { ShelfEngine } from './engine/ShelfEngine';
import { ReminderScheduler } from './engine/ReminderScheduler';
import { TopBarView } from './ui/TopBarView';
import { QuarterTabsView } from './ui/QuarterTabsView';
import { CaptionView } from './ui/CaptionView';
import { BookDetailView } from './ui/BookDetailView';
import { ReminderAlertView } from './ui/ReminderAlertView';
import { VaultDrawerView } from './ui/VaultDrawerView';

async function bootstrap(): Promise<void> {
  const root = document.getElementById('app');
  if (!root) return;

  const logger = LoggerService.getInstance();
  const i18n = LocalizationService.getInstance();

  // Register full EN, RU, TR locale catalogs
  i18n.registerCatalog('en', enCatalog);
  i18n.registerCatalog('ru', ruCatalog);
  i18n.registerCatalog('tr', trCatalog);

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  const currentDay = Math.min(30, now.getDate());

  const store = new AlmanacStore(currentYear);

  // Restore saved locale preference
  const savedLocale = store.storage.loadLocale();
  if (savedLocale) {
    i18n.setLocale(savedLocale);
  }
  document.documentElement.lang = i18n.locale;

  // Restore saved theme preference (light or dark)
  const savedTheme = localStorage.getItem('folio12_theme') || 'light';
  document.documentElement.setAttribute('data-theme', savedTheme);

  // Pre-warm deterministic SVG book covers and spines
  prewarmBookArt(i18n.locale, store.year);

  // Initialize persistence & seed data if empty
  await store.init(currentMonth);

  // Build main DOM hierarchy
  const shelfStage = document.createElement('main');
  shelfStage.className = 'shelf-stage';
  shelfStage.setAttribute('aria-label', 'Memoria 3D Book Shelf');

  const playRingBtn = document.createElement('button');
  playRingBtn.type = 'button';
  playRingBtn.className = 'play-ring';
  playRingBtn.innerHTML =
    '<svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true"><polygon points="5,3 13,8 5,13"/></svg>';

  const prevArrowBtn = document.createElement('button');
  prevArrowBtn.type = 'button';
  prevArrowBtn.className = 'nav-arrow nav-arrow-prev';
  prevArrowBtn.innerHTML =
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>';

  const nextArrowBtn = document.createElement('button');
  nextArrowBtn.type = 'button';
  nextArrowBtn.className = 'nav-arrow nav-arrow-next';
  nextArrowBtn.innerHTML =
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';

  const footer = document.createElement('footer');
  footer.className = 'shelf-footer';
  const footerLeft = document.createElement('span');
  footerLeft.className = 'lbl';
  const footerRight = document.createElement('span');
  footerRight.className = 'lbl';
  footer.append(footerLeft, footerRight);

  const paperGrain = createPaperGrainLayer();

  // Core engines
  const cursorEngine = new CursorEngine(root);
  const detailTransition = new DetailTransition();
  const scheduler = new ReminderScheduler(store);

  // Forward declarations for cross-view coordination
  let shelfEngine!: ShelfEngine;
  let quarterTabs!: QuarterTabsView;
  let captionView!: CaptionView;
  let detailView!: BookDetailView;
  let vaultView!: VaultDrawerView;
  let alertView!: ReminderAlertView;
  let topBar!: TopBarView;

  const syncOverlayFlags = () => {
    shelfEngine.setOverlayState(detailView.isOpen, vaultView.isOpen);
  };

  const openMonthBook = async (monthIndex: number, pageNumber?: number, rect?: DOMRect | null) => {
    const book = store.getBook(monthIndex);
    const defaultPage =
      pageNumber ??
      book.getActiveBookmarkTabs()[0]?.pageNumber ??
      (monthIndex === currentMonth ? currentDay : 1);

    const sourceRect = rect !== undefined ? rect : shelfEngine.getActiveCoverRect();
    shelfEngine.setOverlayState(true, vaultView.isOpen);
    await detailView.open(monthIndex, defaultPage, sourceRect);
  };

  const closeMonthBook = async () => {
    const targetRect = shelfEngine.getActiveCoverRect();
    await detailView.close(targetRect);
    syncOverlayFlags();
  };

  const jumpToMonthAndPage = async (monthIndex: number, pageNumber: number) => {
    shelfEngine.glideToMonth(monthIndex);
    quarterTabs.setActiveMonth(monthIndex);
    captionView.renderImmediate(monthIndex);
    if (detailView.isOpen) {
      await detailView.open(monthIndex, pageNumber, null);
    } else {
      await openMonthBook(monthIndex, pageNumber, shelfEngine.getActiveCoverRect());
    }
  };

  // Instantiate UI Views
  topBar = new TopBarView(store, {
    onOpenVault: () => vaultView.toggle(),
    onJumpToday: () => {
      void jumpToMonthAndPage(currentMonth, currentDay);
    },
    onChangeYear: (nextYear) => {
      void store.setYear(nextYear);
    },
    onChangeLocale: (nextLocale: SupportedLocale) => {
      i18n.setLocale(nextLocale);
      store.storage.saveLocale(nextLocale);
      document.documentElement.lang = nextLocale;
      prewarmBookArt(nextLocale, store.year);
      store.bus.emit('locale:changed', { locale: nextLocale });
      logger.info('Locale', `Switched interface language to ${nextLocale.toUpperCase()}.`);
    },
  });

  quarterTabs = new QuarterTabsView(currentMonth, (targetMonth) => {
    shelfEngine.glideToMonth(targetMonth);
  });

  captionView = new CaptionView(store, currentMonth);

  detailView = new BookDetailView(store, detailTransition, scheduler, {
    onCloseRequest: () => {
      void closeMonthBook();
    },
    onOpenVaultWithTag: (tag) => {
      vaultView.open('search', tag, 'tag');
    },
  });

  vaultView = new VaultDrawerView(store, {
    onJumpToPage: (monthIndex, pageNumber) => {
      void jumpToMonthAndPage(monthIndex, pageNumber);
    },
    onVisibilityChange: () => syncOverlayFlags(),
    getCurrentMonthIndex: () => shelfEngine.activeMonthIndex,
  });

  alertView = new ReminderAlertView({
    onOpenPage: (monthIndex, pageNumber) => {
      void jumpToMonthAndPage(monthIndex, pageNumber);
    },
  });

  // Mount elements in exact z-index layering order
  root.append(
    topBar.element,
    quarterTabs.element,
    shelfStage,
    playRingBtn,
    captionView.element,
    prevArrowBtn,
    nextArrowBtn,
    footer,
    paperGrain,
    detailView.element,
    vaultView.element,
    alertView.element
  );

  // Instantiate Single-rAF ShelfEngine
  shelfEngine = new ShelfEngine(
    shelfStage,
    playRingBtn,
    store,
    cursorEngine,
    detailTransition,
    currentMonth,
    {
      onActiveMonthChange: (monthIndex, direction) => {
        quarterTabs.setActiveMonth(monthIndex);
        captionView.swapToMonth(monthIndex, direction);
        store.bus.emit('book:changed', { monthIndex, direction });
        updateNavArrows(monthIndex);
      },
      onOpenActiveBook: (monthIndex, coverRect) => {
        void openMonthBook(monthIndex, undefined, coverRect);
      },
    }
  );

  const updateNavArrows = (monthIndex: number) => {
    prevArrowBtn.style.opacity = monthIndex <= 0 ? '0.28' : '1';
    prevArrowBtn.style.pointerEvents = monthIndex <= 0 ? 'none' : 'auto';
    nextArrowBtn.style.opacity = monthIndex >= 11 ? '0.28' : '1';
    nextArrowBtn.style.pointerEvents = monthIndex >= 11 ? 'none' : 'auto';
  };
  updateNavArrows(shelfEngine.activeMonthIndex);

  // Navigation arrows
  prevArrowBtn.addEventListener('click', () => shelfEngine.glideBy(-1));
  nextArrowBtn.addEventListener('click', () => shelfEngine.glideBy(1));

  // Reactive store subscriptions
  store.bus.on('bookmark:changed', ({ monthIndex }) => {
    shelfEngine.refreshMonthBookmarks(monthIndex);
    captionView.refreshCounts();
  });

  store.bus.on('page:updated', () => {
    captionView.refreshCounts();
  });

  store.bus.on('almanac:reloaded', () => {
    shelfEngine.refreshBookArt();
    shelfEngine.refreshAllBookmarks();
    captionView.refreshCounts();
    renderStaticChrome();
  });

  store.bus.on('reminder:triggered', (payload) => {
    alertView.show(payload);
  });

  const renderStaticChrome = () => {
    playRingBtn.setAttribute('aria-label', i18n.t('shelf.openRing'));
    prevArrowBtn.setAttribute('aria-label', i18n.t('shelf.prevBook'));
    nextArrowBtn.setAttribute('aria-label', i18n.t('shelf.nextBook'));
    footerLeft.textContent = i18n.t('shelf.footerCopy', { year: store.year });
    footerRight.textContent = i18n.t('shelf.footerShortcuts');
  };

  store.bus.on('locale:changed', () => {
    topBar.render();
    quarterTabs.updateLocale();
    captionView.refreshCounts();
    cursorEngine.updateLocale();
    shelfEngine.refreshBookArt();
    detailView.updateLocale();
    vaultView.updateLocale();
    alertView.updateLocale();
    renderStaticChrome();
  });

  renderStaticChrome();

  // Global keyboard shortcuts
  window.addEventListener('keydown', (e: KeyboardEvent) => {
    const mod = e.ctrlKey || e.metaKey;
    const keyLower = e.key.toLowerCase();

    // Ctrl+K / Cmd+K -> Toggle System Vault drawer
    if (mod && keyLower === 'k') {
      e.preventDefault();
      vaultView.toggle();
      return;
    }

    // Undo / Redo when inside book or not focused on raw text field
    const activeEl = document.activeElement;
    const isTyping =
      activeEl instanceof HTMLInputElement ||
      activeEl instanceof HTMLTextAreaElement ||
      activeEl instanceof HTMLSelectElement;

    if (mod && keyLower === 'z' && !e.shiftKey && !isTyping) {
      e.preventDefault();
      if (store.undo()) {
        detailView.updateLocale();
        shelfEngine.refreshAllBookmarks();
      }
      return;
    }

    if (mod && (keyLower === 'y' || (keyLower === 'z' && e.shiftKey)) && !isTyping) {
      e.preventDefault();
      if (store.redo()) {
        detailView.updateLocale();
        shelfEngine.refreshAllBookmarks();
      }
      return;
    }

    // Escape closes Vault first, then Book Detail dialog
    if (e.key === 'Escape') {
      if (vaultView.isOpen) {
        e.preventDefault();
        vaultView.close();
        return;
      }
      if (detailView.isOpen) {
        e.preventDefault();
        void closeMonthBook();
        return;
      }
    }

    if (vaultView.isOpen || isTyping) return;

    // Inside Book Detail Dialog
    if (detailView.isOpen) {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        detailView.stepPage(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        detailView.stepPage(1);
      } else if (keyLower === 'b') {
        e.preventDefault();
        detailView.toggleBookmarkOnCurrentPage();
      }
      return;
    }

    // On 3D Shelf
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      shelfEngine.glideBy(-1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      shelfEngine.glideBy(1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      void openMonthBook(shelfEngine.activeMonthIndex);
    }
  });

  // Start real-time 1-second reminder scheduler
  scheduler.start();
  logger.info('Bootstrap', 'Memoria initialized cleanly.');
}

void bootstrap();
