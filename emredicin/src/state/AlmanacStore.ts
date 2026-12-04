import {
  AlmanacSnapshot,
  BinarySerializer,
  CommandManager,
  EventBus,
  JsonSerializer,
  LoggerService,
  MonthBookModel,
  PageModel,
  ReminderBookmarkData,
  SetBookmarkCommand,
  ToggleChecklistCommand,
  UpdatePageNoteCommand,
} from '@folio12/almanac-core';
import { IndexedDbStorage } from './IndexedDbStorage';
import { ApiSyncAdapter } from './ApiSyncAdapter';
import { createSeedSnapshot } from '../resources/SeedData';

/**
 * Central reactive application store uniting MonthBookModels, CommandManager (Undo/Redo),
 * EventBus, IndexedDB persistence, and optional FastAPI sync.
 */
export class AlmanacStore {
  readonly bus: EventBus;
  readonly commands: CommandManager;
  readonly storage: IndexedDbStorage;
  readonly api: ApiSyncAdapter;
  readonly jsonSerializer: JsonSerializer;
  readonly binarySerializer: BinarySerializer;
  readonly logger: LoggerService;

  #year: number;
  #books: MonthBookModel[] = [];

  constructor(initialYear: number = new Date().getFullYear()) {
    this.bus = new EventBus();
    this.logger = LoggerService.getInstance();
    this.storage = new IndexedDbStorage();
    this.api = new ApiSyncAdapter(this.bus);
    this.jsonSerializer = new JsonSerializer();
    this.binarySerializer = new BinarySerializer();
    this.#year = initialYear;

    this.commands = new CommandManager(50, (state) => {
      this.bus.emit('history:changed', state);
    });

    this.#buildEmptyBooks();
  }

  get year(): number {
    return this.#year;
  }

  get books(): readonly MonthBookModel[] {
    return this.#books;
  }

  getBook(monthIndex: number): MonthBookModel {
    const safe = ((monthIndex % 12) + 12) % 12;
    return this.#books[safe];
  }

  getPage(monthIndex: number, pageNumber: number): PageModel {
    return this.getBook(monthIndex).getPage(pageNumber);
  }

  async init(currentMonthIndex: number): Promise<void> {
    const stored = await this.storage.loadSnapshot(this.#year);
    if (stored && Array.isArray(stored.pages)) {
      this.#hydrateSnapshot(stored);
      this.logger.info('Store', `Loaded ${stored.pages.length} saved pages for ${this.#year}.`);
    } else {
      const seed = createSeedSnapshot(this.#year, currentMonthIndex);
      this.#hydrateSnapshot(seed);
      await this.storage.saveSnapshot(seed);
      this.logger.info('Store', `Initialized archival seed data (${seed.pages.length} pages) for ${this.#year}.`);
    }
    this.bus.emit('almanac:reloaded', { year: this.#year });

    // Non-blocking health check for optional companion FastAPI server
    void this.api.probeHealth().then(async (ok) => {
      if (ok) {
        const remote = await this.api.fetchSnapshot(this.#year);
        if (remote && remote.pages.length > 0) {
          this.#hydrateSnapshot(remote);
          await this.storage.saveSnapshot(remote);
          this.bus.emit('almanac:reloaded', { year: this.#year });
        }
      }
    });
  }

  async setYear(nextYear: number): Promise<void> {
    if (nextYear < 1970 || nextYear > 2199 || nextYear === this.#year) return;
    this.#year = nextYear;
    this.commands.clear();
    const stored = await this.storage.loadSnapshot(this.#year);
    if (stored) {
      this.#hydrateSnapshot(stored);
    } else {
      this.#buildEmptyBooks();
    }
    this.logger.info('Store', `Switched active ledger year to ${this.#year}.`);
    this.bus.emit('almanac:reloaded', { year: this.#year });
  }

  updatePageNote(monthIndex: number, pageNumber: number, title: string, body: string): void {
    const page = this.getPage(monthIndex, pageNumber);
    if (page.note.title === title && page.note.body === body) return;

    const cmd = new UpdatePageNoteCommand(page, title, body, (mutatedPage, bmChanged) => {
      this.#handleMutation(mutatedPage, bmChanged);
    });
    this.commands.execute(cmd);
    this.logger.debug('Store', `Saved note on M${monthIndex + 1} P${String(pageNumber).padStart(2, '0')}.`);
  }

  setBookmark(
    monthIndex: number,
    pageNumber: number,
    data: Omit<ReminderBookmarkData, 'id'>
  ): void {
    const page = this.getPage(monthIndex, pageNumber);
    const cmd = new SetBookmarkCommand(page, data, (mutatedPage, bmChanged) => {
      this.#handleMutation(mutatedPage, bmChanged);
    });
    this.commands.execute(cmd);
    this.logger.info(
      'Bookmark',
      `Set ${data.colorHex} bookmark on M${monthIndex + 1} P${String(pageNumber).padStart(2, '0')}.`
    );
  }

  removeBookmark(monthIndex: number, pageNumber: number): void {
    const page = this.getPage(monthIndex, pageNumber);
    if (!page.bookmark) return;
    const cmd = new SetBookmarkCommand(page, null, (mutatedPage, bmChanged) => {
      this.#handleMutation(mutatedPage, bmChanged);
    });
    this.commands.execute(cmd);
    this.logger.info(
      'Bookmark',
      `Removed bookmark from M${monthIndex + 1} P${String(pageNumber).padStart(2, '0')}.`
    );
  }

  toggleChecklist(monthIndex: number, pageNumber: number, lineIndex: number): void {
    const page = this.getPage(monthIndex, pageNumber);
    const cmd = new ToggleChecklistCommand(page, lineIndex, (mutatedPage, bmChanged) => {
      this.#handleMutation(mutatedPage, bmChanged);
    });
    this.commands.execute(cmd);
    this.logger.debug(
      'Checklist',
      `Toggled checklist line ${lineIndex + 1} on M${monthIndex + 1} P${String(pageNumber).padStart(2, '0')}.`
    );
  }

  undo(): boolean {
    const did = this.commands.undo();
    if (did) {
      this.logger.debug('History', 'Executed Undo command.');
    }
    return did;
  }

  redo(): boolean {
    const did = this.commands.redo();
    if (did) {
      this.logger.debug('History', 'Executed Redo command.');
    }
    return did;
  }

  getSnapshot(): AlmanacSnapshot {
    const pages = this.#books.flatMap((book) => book.getNonEmptySnapshots());
    return {
      version: 1,
      year: this.#year,
      exportedAt: Date.now(),
      pages,
    };
  }

  exportJson(): string {
    return this.jsonSerializer.serialize(this.getSnapshot());
  }

  exportBinary(): Uint8Array {
    return this.binarySerializer.serialize(this.getSnapshot());
  }

  async importJson(raw: string): Promise<number> {
    const snap = this.jsonSerializer.deserialize(raw);
    this.#year = snap.year;
    this.commands.clear();
    this.#hydrateSnapshot(snap);
    await this.#persist();
    this.logger.info('Import', `Imported ${snap.pages.length} pages from JSON.`);
    this.bus.emit('almanac:reloaded', { year: this.#year });
    return snap.pages.length;
  }

  async importBinary(bytes: Uint8Array): Promise<number> {
    const snap = this.binarySerializer.deserialize(bytes);
    this.#year = snap.year;
    this.commands.clear();
    this.#hydrateSnapshot(snap);
    await this.#persist();
    this.logger.info('Import', `Verified CRC32 and imported ${snap.pages.length} pages from .almn binary.`);
    this.bus.emit('almanac:reloaded', { year: this.#year });
    return snap.pages.length;
  }

  async loadDemoData(currentMonthIndex: number): Promise<void> {
    const seed = createSeedSnapshot(this.#year, currentMonthIndex);
    this.commands.clear();
    this.#hydrateSnapshot(seed);
    await this.#persist();
    this.logger.info('Store', `Loaded demo dataset (${seed.pages.length} sample pages).`);
    this.bus.emit('almanac:reloaded', { year: this.#year });
  }

  async resetAllData(): Promise<void> {
    this.commands.clear();
    this.#buildEmptyBooks();
    await this.storage.clearSnapshot(this.#year);
    await this.#persist();
    this.logger.warn('Store', `Reset all almanac data for ${this.#year}.`);
    this.bus.emit('almanac:reloaded', { year: this.#year });
  }

  #buildEmptyBooks(): void {
    this.#books = [];
    for (let m = 0; m < 12; m++) {
      this.#books.push(new MonthBookModel(m));
    }
  }

  #hydrateSnapshot(snapshot: AlmanacSnapshot): void {
    this.#books = [];
    for (let m = 0; m < 12; m++) {
      const monthPages = snapshot.pages.filter((p) => p.monthIndex === m);
      this.#books.push(new MonthBookModel(m, monthPages));
    }
  }

  #handleMutation(page: PageModel, bookmarkChanged: boolean): void {
    const snapshot = page.toSnapshot();
    this.bus.emit('page:updated', {
      monthIndex: page.monthIndex,
      pageNumber: page.pageNumber,
      snapshot,
    });
    if (bookmarkChanged) {
      this.bus.emit('bookmark:changed', {
        monthIndex: page.monthIndex,
        pageNumber: page.pageNumber,
      });
    }
    void this.#persist();
  }

  async #persist(): Promise<void> {
    const snap = this.getSnapshot();
    await this.storage.saveSnapshot(snap);
    void this.api.pushSnapshot(snap);
  }
}
