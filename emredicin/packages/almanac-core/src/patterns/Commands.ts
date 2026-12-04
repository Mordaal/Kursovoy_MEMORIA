import { ICommand } from './CommandManager';
import { PageModel, PageSnapshot } from '../domain/PageModel';
import { ReminderBookmark, ReminderBookmarkData } from '../domain/ReminderBookmark';
import { TextProcessor } from '../regex/TextProcessor';

export type PageMutationCallback = (page: PageModel, bookmarkChanged: boolean) => void;

/**
 * Reversible command updating a page's title and body note text.
 */
export class UpdatePageNoteCommand implements ICommand {
  readonly name = 'UpdatePageNote';
  readonly #page: PageModel;
  readonly #before: PageSnapshot;
  readonly #newTitle: string;
  readonly #newBody: string;
  readonly #onMutated?: PageMutationCallback;

  constructor(page: PageModel, newTitle: string, newBody: string, onMutated?: PageMutationCallback) {
    this.#page = page;
    this.#before = page.toSnapshot();
    this.#newTitle = newTitle;
    this.#newBody = newBody;
    this.#onMutated = onMutated;
  }

  execute(): void {
    this.#page.updateNote(this.#newTitle, this.#newBody);
    this.#onMutated?.(this.#page, false);
  }

  undo(): void {
    this.#page.applySnapshot(this.#before);
    this.#onMutated?.(this.#page, false);
  }
}

/**
 * Reversible command attaching, modifying, or removing a colored ReminderBookmark on a page.
 */
export class SetBookmarkCommand implements ICommand {
  readonly name = 'SetBookmark';
  readonly #page: PageModel;
  readonly #before: PageSnapshot;
  readonly #nextData: Omit<ReminderBookmarkData, 'id'> | null;
  readonly #onMutated?: PageMutationCallback;

  constructor(
    page: PageModel,
    nextData: Omit<ReminderBookmarkData, 'id'> | null,
    onMutated?: PageMutationCallback
  ) {
    this.#page = page;
    this.#before = page.toSnapshot();
    this.#nextData = nextData ? { ...nextData } : null;
    this.#onMutated = onMutated;
  }

  execute(): void {
    if (this.#nextData === null) {
      this.#page.setBookmark(null);
    } else {
      const bm = new ReminderBookmark({
        id: `${this.#page.id}-bm`,
        colorHex: this.#nextData.colorHex,
        label: this.#nextData.label ?? '',
        reminderHour: this.#nextData.reminderHour ?? null,
        reminderMinute: this.#nextData.reminderMinute ?? null,
        armed: this.#nextData.armed ?? false,
      });
      this.#page.setBookmark(bm);
    }
    this.#onMutated?.(this.#page, true);
  }

  undo(): void {
    this.#page.applySnapshot(this.#before);
    this.#onMutated?.(this.#page, true);
  }
}

/**
 * Reversible command toggling a [ ] / [x] checklist line inside a page's note text.
 */
export class ToggleChecklistCommand implements ICommand {
  readonly name = 'ToggleChecklist';
  readonly #page: PageModel;
  readonly #before: PageSnapshot;
  readonly #lineIndex: number;
  readonly #onMutated?: PageMutationCallback;

  constructor(page: PageModel, lineIndex: number, onMutated?: PageMutationCallback) {
    this.#page = page;
    this.#before = page.toSnapshot();
    this.#lineIndex = lineIndex;
    this.#onMutated = onMutated;
  }

  execute(): void {
    const toggledBody = TextProcessor.toggleChecklistLine(this.#before.body, this.#lineIndex);
    this.#page.updateNote(this.#before.title, toggledBody);
    this.#onMutated?.(this.#page, false);
  }

  undo(): void {
    this.#page.applySnapshot(this.#before);
    this.#onMutated?.(this.#page, false);
  }
}
