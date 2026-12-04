import {
  ALMANAC_CORE_VERSION,
  BinarySerializer,
  createSearchStrategy,
  LocalizationService,
  LogLevel,
  MONTHS_METADATA,
  SearchStrategyKind,
  splitHighlightSegments,
} from '@folio12/almanac-core';
import { AlmanacStore } from '../state/AlmanacStore';

type VaultTab = 'search' | 'binary' | 'logs' | 'data';

export interface VaultDrawerCallbacks {
  onJumpToPage: (monthIndex: number, pageNumber: number) => void;
  onVisibilityChange: (isOpen: boolean) => void;
  getCurrentMonthIndex: () => number;
}

/**
 * Right-side System Vault Drawer revealing via WAAPI clip-path: inset(0 0 0 100%) <-> inset(0 0 0 0).
 * Houses 4 boxed tabs: SEARCH, BINARY / JSON (with Live Hex Viewer), LOGS, and DATA & INFO.
 */
export class VaultDrawerView {
  readonly element: HTMLElement;
  readonly #store: AlmanacStore;
  readonly #callbacks: VaultDrawerCallbacks;

  #isOpen = false;
  #activeTab: VaultTab = 'search';
  #anim: Animation | null = null;

  // Search state
  #searchQuery = '';
  #searchStrategy: SearchStrategyKind = 'regex';
  #flags = new Set<string>(['i', 'u']);

  // Logs state
  #logFilter: LogLevel | 'ALL' = 'ALL';

  // Reset confirmation state (no window.confirm)
  #confirmingReset = false;
  #importStatusMsg = '';
  #importStatusError = false;

  // DOM refs
  readonly #titleEl: HTMLHeadingElement;
  readonly #closeBtn: HTMLButtonElement;
  readonly #tabButtons = new Map<VaultTab, HTMLButtonElement>();
  readonly #bodyEl: HTMLDivElement;

  readonly #jsonFileInput: HTMLInputElement;
  readonly #almnFileInput: HTMLInputElement;

  constructor(store: AlmanacStore, callbacks: VaultDrawerCallbacks) {
    this.#store = store;
    this.#callbacks = callbacks;

    this.element = document.createElement('aside');
    this.element.className = 'vault-drawer';
    this.element.setAttribute('role', 'dialog');
    this.element.setAttribute('aria-modal', 'true');
    this.element.setAttribute('aria-labelledby', 'vault-title');
    this.element.setAttribute('hidden', '');

    // Header
    const header = document.createElement('div');
    header.className = 'vault-header';

    this.#titleEl = document.createElement('h2');
    this.#titleEl.id = 'vault-title';
    this.#titleEl.className = 'vault-title';

    this.#closeBtn = document.createElement('button');
    this.#closeBtn.type = 'button';
    this.#closeBtn.className = 'lbl box btn-action';
    this.#closeBtn.addEventListener('click', () => this.close());

    header.append(this.#titleEl, this.#closeBtn);

    // 4 Boxed Tabs
    const tabsNav = document.createElement('div');
    tabsNav.className = 'vault-tabs';
    tabsNav.setAttribute('role', 'tablist');

    const tabs: VaultTab[] = ['search', 'binary', 'logs', 'data'];
    for (const tab of tabs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lbl box vault-tab-btn';
      btn.setAttribute('role', 'tab');
      btn.addEventListener('click', () => {
        this.#activeTab = tab;
        this.#confirmingReset = false;
        this.#renderTabs();
        this.#renderBody();
      });
      this.#tabButtons.set(tab, btn);
      tabsNav.appendChild(btn);
    }

    this.#bodyEl = document.createElement('div');
    this.#bodyEl.className = 'vault-body';

    // Hidden file inputs for import
    this.#jsonFileInput = document.createElement('input');
    this.#jsonFileInput.type = 'file';
    this.#jsonFileInput.accept = '.json,application/json';
    this.#jsonFileInput.hidden = true;
    this.#jsonFileInput.addEventListener('change', () => void this.#handleJsonFileImport());

    this.#almnFileInput = document.createElement('input');
    this.#almnFileInput.type = 'file';
    this.#almnFileInput.accept = '.almn,application/octet-stream';
    this.#almnFileInput.hidden = true;
    this.#almnFileInput.addEventListener('change', () => void this.#handleAlmnFileImport());

    this.element.append(header, tabsNav, this.#bodyEl, this.#jsonFileInput, this.#almnFileInput);

    // Subscribe to logger updates & store updates
    this.#store.logger.subscribe(() => {
      if (this.#isOpen && this.#activeTab === 'logs') {
        this.#renderBody();
      }
    });
    this.#store.bus.on('page:updated', () => {
      if (this.#isOpen && (this.#activeTab === 'binary' || this.#activeTab === 'search')) {
        this.#renderBody();
      }
    });
    this.#store.bus.on('almanac:reloaded', () => {
      if (this.#isOpen) this.#renderBody();
    });

    this.updateLocale();
  }

  get isOpen(): boolean {
    return this.#isOpen;
  }

  open(tab: VaultTab = 'search', initialQuery?: string, strategy?: SearchStrategyKind): void {
    this.#activeTab = tab;
    if (initialQuery !== undefined) this.#searchQuery = initialQuery;
    if (strategy !== undefined) this.#searchStrategy = strategy;
    this.#confirmingReset = false;

    this.#renderHeaderAndTabs();
    this.#renderBody();

    if (this.#isOpen) {
      this.#focusSearchIfApplicable();
      return;
    }

    this.#isOpen = true;
    this.#callbacks.onVisibilityChange(true);
    this.#anim?.cancel();
    this.element.removeAttribute('hidden');

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      this.element.style.clipPath = 'inset(0 0 0 0)';
      this.#focusSearchIfApplicable();
      return;
    }

    this.#anim = this.element.animate(
      [{ clipPath: 'inset(0 0 0 100%)' }, { clipPath: 'inset(0 0 0 0)' }],
      {
        duration: 360,
        easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
        fill: 'both',
      }
    );
    this.#anim.onfinish = () => {
      this.element.style.clipPath = 'inset(0 0 0 0)';
      this.#focusSearchIfApplicable();
    };
  }

  close(): void {
    if (!this.#isOpen) return;
    this.#isOpen = false;
    this.#callbacks.onVisibilityChange(false);
    this.#anim?.cancel();

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      this.element.setAttribute('hidden', '');
      return;
    }

    this.#anim = this.element.animate(
      [{ clipPath: 'inset(0 0 0 0)' }, { clipPath: 'inset(0 0 0 100%)' }],
      {
        duration: 280,
        easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
        fill: 'forwards',
      }
    );
    this.#anim.onfinish = () => {
      if (!this.#isOpen) {
        this.element.setAttribute('hidden', '');
      }
    };
  }

  toggle(): void {
    if (this.#isOpen) this.close();
    else this.open(this.#activeTab);
  }

  updateLocale(): void {
    this.#renderHeaderAndTabs();
    if (this.#isOpen) this.#renderBody();
  }

  #focusSearchIfApplicable(): void {
    if (this.#activeTab === 'search') {
      const input = this.#bodyEl.querySelector<HTMLInputElement>('.vault-search-input');
      input?.focus();
    }
  }

  #renderHeaderAndTabs(): void {
    const i18n = LocalizationService.getInstance();
    this.#titleEl.textContent = i18n.t('vault.title');
    this.#closeBtn.textContent = i18n.t('vault.close');
    this.#tabButtons.get('search')!.textContent = i18n.t('vault.tabSearch');
    this.#tabButtons.get('binary')!.textContent = i18n.t('vault.tabBinary');
    this.#tabButtons.get('logs')!.textContent = i18n.t('vault.tabLogs');
    this.#tabButtons.get('data')!.textContent = i18n.t('vault.tabData');
    this.#renderTabs();
  }

  #renderTabs(): void {
    for (const [tab, btn] of this.#tabButtons.entries()) {
      const active = tab === this.#activeTab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    }
  }

  #renderBody(): void {
    this.#bodyEl.textContent = '';
    if (this.#activeTab === 'search') this.#renderSearchTab();
    else if (this.#activeTab === 'binary') this.#renderBinaryTab();
    else if (this.#activeTab === 'logs') this.#renderLogsTab();
    else this.#renderDataTab();
  }

  #renderSearchTab(): void {
    const i18n = LocalizationService.getInstance();

    const controls = document.createElement('div');
    controls.className = 'vault-search-controls';

    // Strategy switcher
    const stratRow = document.createElement('div');
    stratRow.className = 'seg-group';
    const strategies: Array<{ kind: SearchStrategyKind; labelKey: string }> = [
      { kind: 'regex', labelKey: 'vault.strategyRegex' },
      { kind: 'tag', labelKey: 'vault.strategyTag' },
      { kind: 'color', labelKey: 'vault.strategyColor' },
    ];
    for (const st of strategies) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lbl box seg-btn';
      btn.textContent = i18n.t(st.labelKey);
      btn.classList.toggle('is-active', this.#searchStrategy === st.kind);
      btn.addEventListener('click', () => {
        this.#searchStrategy = st.kind;
        this.#renderBody();
      });
      stratRow.appendChild(btn);
    }

    // Flags (i, m, u)
    const flagsRow = document.createElement('div');
    flagsRow.className = 'seg-group';
    for (const fl of ['i', 'm', 'u']) {
      const fBtn = document.createElement('button');
      fBtn.type = 'button';
      fBtn.className = 'lbl box seg-btn mono';
      fBtn.textContent = `/${fl}`;
      fBtn.classList.toggle('is-active', this.#flags.has(fl));
      fBtn.disabled = this.#searchStrategy !== 'regex';
      fBtn.addEventListener('click', () => {
        if (this.#flags.has(fl)) this.#flags.delete(fl);
        else this.#flags.add(fl);
        this.#renderBody();
      });
      flagsRow.appendChild(fBtn);
    }

    const topMetaRow = document.createElement('div');
    topMetaRow.className = 'vault-row-between';
    topMetaRow.append(stratRow, flagsRow);

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'editorial-input mono vault-search-input';
    input.placeholder = i18n.t('vault.searchPlaceholder');
    input.value = this.#searchQuery;

    const resultsContainer = document.createElement('div');
    resultsContainer.className = 'vault-search-results';

    const runSearch = () => {
      this.#searchQuery = input.value;
      this.#renderSearchResults(resultsContainer);
    };
    input.addEventListener('input', runSearch);

    controls.append(topMetaRow, input);
    this.#bodyEl.append(controls, resultsContainer);
    this.#renderSearchResults(resultsContainer);
  }

  #renderSearchResults(container: HTMLElement): void {
    const i18n = LocalizationService.getInstance();
    container.textContent = '';

    const flagStr = Array.from(this.#flags).join('');
    const strategy = createSearchStrategy(this.#searchStrategy);
    const out = strategy.execute(this.#store.books, {
      pattern: this.#searchQuery,
      flags: flagStr,
    });

    if (out.error) {
      const errBox = document.createElement('div');
      errBox.className = 'vault-error-box mono';
      errBox.textContent = out.error;
      container.appendChild(errBox);
      return;
    }

    const summary = document.createElement('div');
    summary.className = 'lbl vault-results-count';
    summary.textContent = i18n.t('vault.resultsCount', {
      count: i18n.formatNumber(out.matches.length),
    });
    container.appendChild(summary);

    if (out.matches.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'vault-empty';
      empty.textContent = i18n.t('vault.noMatches');
      container.appendChild(empty);
      return;
    }

    const list = document.createElement('div');
    list.className = 'search-list';

    for (const m of out.matches) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'search-result-row';

      const head = document.createElement('div');
      head.className = 'search-result-head';

      const loc = document.createElement('span');
      loc.className = 'lbl search-result-loc';
      const monthName = MONTHS_METADATA[m.monthIndex].names[i18n.locale].toUpperCase();
      loc.textContent = `${monthName} · P${String(m.pageNumber).padStart(2, '0')}`;

      head.appendChild(loc);
      if (m.bookmarkColor) {
        const swatch = document.createElement('span');
        swatch.className = 'search-result-swatch';
        swatch.style.backgroundColor = m.bookmarkColor;
        swatch.title = m.bookmarkColor;
        head.appendChild(swatch);
      }

      const title = document.createElement('div');
      title.className = 'search-result-title';
      title.textContent = m.title || loc.textContent;

      const snippet = document.createElement('div');
      snippet.className = 'search-result-snippet';
      const segs = splitHighlightSegments(m.snippet, this.#searchQuery, flagStr, this.#searchStrategy);
      for (const seg of segs) {
        if (seg.mark) {
          const mark = document.createElement('mark');
          mark.textContent = seg.text;
          snippet.appendChild(mark);
        } else {
          snippet.appendChild(document.createTextNode(seg.text));
        }
      }

      row.append(head, title, snippet);
      row.addEventListener('click', () => {
        this.close();
        this.#callbacks.onJumpToPage(m.monthIndex, m.pageNumber);
      });
      list.appendChild(row);
    }

    container.appendChild(list);
  }

  #renderBinaryTab(): void {
    const i18n = LocalizationService.getInstance();
    const jsonText = this.#store.exportJson();
    const jsonBytes = new TextEncoder().encode(jsonText).byteLength;
    const almnBytes = this.#store.exportBinary();
    const binLen = almnBytes.byteLength;

    // Export / Import buttons
    const actionGrid = document.createElement('div');
    actionGrid.className = 'vault-action-grid';

    const expJsonBtn = document.createElement('button');
    expJsonBtn.type = 'button';
    expJsonBtn.className = 'lbl box btn-action';
    expJsonBtn.textContent = i18n.t('vault.exportJson');
    expJsonBtn.addEventListener('click', () => {
      downloadBlob(
        new Blob([jsonText], { type: 'application/json' }),
        `folio12-${this.#store.year}.json`
      );
    });

    const impJsonBtn = document.createElement('button');
    impJsonBtn.type = 'button';
    impJsonBtn.className = 'lbl box btn-action';
    impJsonBtn.textContent = i18n.t('vault.importJson');
    impJsonBtn.addEventListener('click', () => this.#jsonFileInput.click());

    const expAlmnBtn = document.createElement('button');
    expAlmnBtn.type = 'button';
    expAlmnBtn.className = 'lbl box btn-action is-cobalt';
    expAlmnBtn.textContent = i18n.t('vault.exportAlmn');
    expAlmnBtn.addEventListener('click', () => {
      downloadBlob(
        new Blob([almnBytes.buffer as ArrayBuffer], { type: 'application/octet-stream' }),
        `folio12-${this.#store.year}.almn`
      );
    });

    const impAlmnBtn = document.createElement('button');
    impAlmnBtn.type = 'button';
    impAlmnBtn.className = 'lbl box btn-action';
    impAlmnBtn.textContent = i18n.t('vault.importAlmn');
    impAlmnBtn.addEventListener('click', () => this.#almnFileInput.click());

    actionGrid.append(expJsonBtn, impJsonBtn, expAlmnBtn, impAlmnBtn);
    this.#bodyEl.appendChild(actionGrid);

    if (this.#importStatusMsg) {
      const status = document.createElement('div');
      status.className = this.#importStatusError ? 'vault-error-box mono' : 'vault-ok-box mono';
      status.textContent = this.#importStatusMsg;
      this.#bodyEl.appendChild(status);
    }

    // Live Byte-Size Comparison Bar
    const compSec = document.createElement('div');
    compSec.className = 'vault-section';

    const compTitle = document.createElement('div');
    compTitle.className = 'lbl vault-sec-title';
    compTitle.textContent = i18n.t('vault.sizeComparison');

    const maxBytes = Math.max(jsonBytes, binLen, 1);
    const ratio = Math.round((binLen / Math.max(1, jsonBytes)) * 100);

    const bars = document.createElement('div');
    bars.className = 'size-bars';
    bars.append(
      this.#createSizeRow('JSON', jsonBytes, (jsonBytes / maxBytes) * 100, 'bar-json'),
      this.#createSizeRow(`.ALMN (${ratio}%)`, binLen, (binLen / maxBytes) * 100, 'bar-almn')
    );

    compSec.append(compTitle, bars);
    this.#bodyEl.appendChild(compSec);

    // Live Monospace Hex & ASCII Dump Viewer
    const hexSec = document.createElement('div');
    hexSec.className = 'vault-section';

    const hexHeader = document.createElement('div');
    hexHeader.className = 'vault-row-between';

    const hexTitle = document.createElement('div');
    hexTitle.className = 'lbl vault-sec-title';
    hexTitle.textContent = i18n.t('vault.hexViewerTitle');

    const legend = document.createElement('div');
    legend.className = 'hex-legend';
    legend.innerHTML = `
      <span class="lbl hex-leg-hdr">${i18n.t('vault.legendHeader')}</span>
      <span class="lbl hex-leg-rec">${i18n.t('vault.legendRecord')}</span>
      <span class="lbl hex-leg-crc">${i18n.t('vault.legendCrc')}</span>
    `;

    hexHeader.append(hexTitle, legend);

    const dumpBox = document.createElement('div');
    dumpBox.className = 'hex-dump mono';

    const { rows } = BinarySerializer.buildHexDump(almnBytes, 256);
    const totalLen = almnBytes.byteLength;
    const crcStart = Math.max(0, totalLen - 4);

    for (const row of rows) {
      const line = document.createElement('div');
      line.className = 'hex-row';

      const offSpan = document.createElement('span');
      offSpan.className = 'hex-off';
      offSpan.textContent = row.offset.toString(16).toUpperCase().padStart(4, '0');

      const bytesSpan = document.createElement('span');
      bytesSpan.className = 'hex-bytes';

      for (let i = 0; i < 16; i++) {
        const bEl = document.createElement('span');
        const absOffset = row.offset + i;
        if (i < row.bytes.length) {
          bEl.textContent = row.bytes[i].toString(16).toUpperCase().padStart(2, '0');
          if (absOffset < 11) bEl.className = 'hb-hdr';
          else if (absOffset >= crcStart) bEl.className = 'hb-crc';
          else bEl.className = 'hb-rec';
        } else {
          bEl.textContent = '  ';
        }
        bytesSpan.appendChild(bEl);
      }

      const asciiSpan = document.createElement('span');
      asciiSpan.className = 'hex-ascii';
      asciiSpan.textContent = row.ascii;

      line.append(offSpan, bytesSpan, asciiSpan);
      dumpBox.appendChild(line);
    }

    hexSec.append(hexHeader, dumpBox);
    this.#bodyEl.appendChild(hexSec);
  }

  #createSizeRow(label: string, bytes: number, pct: number, barClass: string): HTMLDivElement {
    const i18n = LocalizationService.getInstance();
    const row = document.createElement('div');
    row.className = 'size-bar-row';

    const top = document.createElement('div');
    top.className = 'vault-row-between';
    const l = document.createElement('span');
    l.className = 'lbl';
    l.textContent = label;
    const v = document.createElement('span');
    v.className = 'mono size-val';
    v.textContent = `${i18n.formatNumber(bytes)} B`;
    top.append(l, v);

    const track = document.createElement('div');
    track.className = 'size-track';
    const fill = document.createElement('div');
    fill.className = `size-fill ${barClass}`;
    fill.style.transform = `scaleX(${Math.max(0.03, Math.min(1, pct / 100)).toFixed(3)})`;
    track.appendChild(fill);

    row.append(top, track);
    return row;
  }

  #renderLogsTab(): void {
    const i18n = LocalizationService.getInstance();

    const toolbar = document.createElement('div');
    toolbar.className = 'vault-row-between vault-log-bar';

    const filterGroup = document.createElement('div');
    filterGroup.className = 'seg-group';
    const levels: Array<LogLevel | 'ALL'> = ['ALL', 'DEBUG', 'INFO', 'WARN', 'ERROR'];
    for (const lvl of levels) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lbl box seg-btn';
      btn.textContent = lvl === 'ALL' ? i18n.t('vault.logsAll') : lvl;
      btn.classList.toggle('is-active', this.#logFilter === lvl);
      btn.addEventListener('click', () => {
        this.#logFilter = lvl;
        this.#renderBody();
      });
      filterGroup.appendChild(btn);
    }

    const rightActs = document.createElement('div');
    rightActs.className = 'seg-group';

    const dlBtn = document.createElement('button');
    dlBtn.type = 'button';
    dlBtn.className = 'lbl box seg-btn';
    dlBtn.textContent = i18n.t('vault.logsDownload');
    dlBtn.addEventListener('click', () => {
      downloadBlob(
        new Blob([this.#store.logger.exportText()], { type: 'text/plain;charset=utf-8' }),
        `folio12-logs-${this.#store.year}.log`
      );
    });

    const clrBtn = document.createElement('button');
    clrBtn.type = 'button';
    clrBtn.className = 'lbl box seg-btn';
    clrBtn.textContent = i18n.t('vault.logsClear');
    clrBtn.addEventListener('click', () => {
      this.#store.logger.clear();
      this.#renderBody();
    });

    rightActs.append(dlBtn, clrBtn);
    toolbar.append(filterGroup, rightActs);

    const consoleBox = document.createElement('div');
    consoleBox.className = 'log-console mono';

    const entries = [...this.#store.logger.getEntries(this.#logFilter)].reverse();
    if (entries.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'vault-empty';
      empty.textContent = i18n.t('vault.logsEmpty');
      consoleBox.appendChild(empty);
    } else {
      for (const e of entries) {
        const line = document.createElement('div');
        line.className = `log-row log-${e.level.toLowerCase()}`;

        const ts = document.createElement('span');
        ts.className = 'log-ts';
        ts.textContent = i18n.formatTimeStamp(e.timestamp);

        const lvl = document.createElement('span');
        lvl.className = 'log-lvl';
        lvl.textContent = e.level;

        const scope = document.createElement('span');
        scope.className = 'log-scope';
        scope.textContent = `[${e.scope}]`;

        const msg = document.createElement('span');
        msg.className = 'log-msg';
        msg.textContent = e.message;

        line.append(ts, lvl, scope, msg);
        consoleBox.appendChild(line);
      }
    }

    this.#bodyEl.append(toolbar, consoleBox);
  }

  #renderDataTab(): void {
    const i18n = LocalizationService.getInstance();

    // Seed / Reset actions
    const actionsRow = document.createElement('div');
    actionsRow.className = 'vault-data-actions';

    const seedBtn = document.createElement('button');
    seedBtn.type = 'button';
    seedBtn.className = 'lbl box btn-action is-cobalt';
    seedBtn.textContent = i18n.t('vault.loadDemo');
    seedBtn.addEventListener('click', () => {
      void this.#store.loadDemoData(this.#callbacks.getCurrentMonthIndex());
    });
    actionsRow.appendChild(seedBtn);

    if (!this.#confirmingReset) {
      const resetBtn = document.createElement('button');
      resetBtn.type = 'button';
      resetBtn.className = 'lbl box btn-action btn-danger';
      resetBtn.textContent = i18n.t('vault.resetAll');
      resetBtn.addEventListener('click', () => {
        this.#confirmingReset = true;
        this.#renderBody();
      });
      actionsRow.appendChild(resetBtn);
    } else {
      const confirmBtn = document.createElement('button');
      confirmBtn.type = 'button';
      confirmBtn.className = 'lbl box btn-action btn-danger is-solid';
      confirmBtn.textContent = i18n.t('vault.confirmReset');
      confirmBtn.addEventListener('click', () => {
        this.#confirmingReset = false;
        void this.#store.resetAllData();
      });

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'lbl box btn-action';
      cancelBtn.textContent = i18n.t('vault.cancel');
      cancelBtn.addEventListener('click', () => {
        this.#confirmingReset = false;
        this.#renderBody();
      });
      actionsRow.append(confirmBtn, cancelBtn);
    }

    // Intl Locale Preview
    const intlSec = document.createElement('div');
    intlSec.className = 'vault-section';
    const intlTitle = document.createElement('div');
    intlTitle.className = 'lbl vault-sec-title';
    intlTitle.textContent = i18n.t('vault.intlPreview');

    const now = new Date();
    const dl = document.createElement('dl');
    dl.className = 'info-dl';
    const rows: Array<[string, string]> = [
      [
        i18n.t('vault.dateSample'),
        i18n.formatFullDate(this.#store.year, now.getMonth(), Math.min(30, now.getDate())),
      ],
      [i18n.t('vault.numberSample'), i18n.formatNumber(12345.67)],
      [i18n.t('vault.relativeSample'), i18n.formatRelativeTime(Date.now() - 1000 * 60 * 15)],
      [
        i18n.t('vault.storageMode'),
        this.#store.api.isConnected ? i18n.t('topbar.modeApi') : i18n.t('topbar.modeLocal'),
      ],
    ];
    for (const [k, v] of rows) {
      const dt = document.createElement('dt');
      dt.className = 'lbl';
      dt.textContent = k;
      const dd = document.createElement('dd');
      dd.textContent = v;
      dl.append(dt, dd);
    }
    intlSec.append(intlTitle, dl);

    // Core Info
    const coreSec = document.createElement('div');
    coreSec.className = 'vault-section';
    const coreTitle = document.createElement('div');
    coreTitle.className = 'lbl vault-sec-title';
    coreTitle.textContent = i18n.t('vault.coreInfo');

    const coreList = document.createElement('dl');
    coreList.className = 'info-dl mono';
    const coreEntries: Array<[string, string]> = [
      ['Library', `@folio12/almanac-core v${ALMANAC_CORE_VERSION}`],
      ['Binary Protocol', 'ALMN v1 · Big-Endian · IEEE 802.3 CRC32'],
      ['Capacity', '12 Books × 30 Pages = 360 Archival Pages'],
      ['Motion Engine', '1× rAF Physics Loop + WAAPI · 0 CSS @keyframes'],
    ];
    for (const [k, v] of coreEntries) {
      const dt = document.createElement('dt');
      dt.className = 'lbl';
      dt.textContent = k;
      const dd = document.createElement('dd');
      dd.textContent = v;
      coreList.append(dt, dd);
    }
    coreSec.append(coreTitle, coreList);

    this.#bodyEl.append(actionsRow, intlSec, coreSec);
  }

  async #handleJsonFileImport(): Promise<void> {
    const file = this.#jsonFileInput.files?.[0];
    this.#jsonFileInput.value = '';
    if (!file) return;

    const i18n = LocalizationService.getInstance();
    try {
      const text = await file.text();
      const count = await this.#store.importJson(text);
      this.#importStatusError = false;
      this.#importStatusMsg = i18n.t('vault.importSuccess', { count });
    } catch (err) {
      this.#importStatusError = true;
      this.#importStatusMsg = i18n.t('vault.importError', { error: (err as Error).message });
      this.#store.logger.error('Import', (err as Error).message);
    }
    this.#renderBody();
  }

  async #handleAlmnFileImport(): Promise<void> {
    const file = this.#almnFileInput.files?.[0];
    this.#almnFileInput.value = '';
    if (!file) return;

    const i18n = LocalizationService.getInstance();
    try {
      const buf = await file.arrayBuffer();
      const count = await this.#store.importBinary(new Uint8Array(buf));
      this.#importStatusError = false;
      this.#importStatusMsg = i18n.t('vault.importSuccess', { count });
    } catch (err) {
      this.#importStatusError = true;
      this.#importStatusMsg = i18n.t('vault.importError', { error: (err as Error).message });
      this.#store.logger.error('Import', (err as Error).message);
    }
    this.#renderBody();
  }
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
