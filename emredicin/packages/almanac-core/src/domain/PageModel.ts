import { AbstractEntity, InvalidBoundsError } from './AbstractEntity';
import { TextNoteItem } from './TextNoteItem';
import { ReminderBookmark } from './ReminderBookmark';
import { ChecklistItem } from './ChecklistItem';
import { AbstractPageItem } from './AbstractPageItem';
import { TextProcessor } from '../regex/TextProcessor';

export type PriorityLevel = 'none' | 'low' | 'med' | 'high';

export const PRIORITY_TO_CODE: Record<PriorityLevel, number> = {
  none: 0,
  low: 1,
  med: 2,
  high: 3,
};

export const CODE_TO_PRIORITY: Record<number, PriorityLevel> = {
  0: 'none',
  1: 'low',
  2: 'med',
  3: 'high',
};

export interface PageSnapshot {
  monthIndex: number;
  pageNumber: number;
  title: string;
  body: string;
  priority: PriorityLevel;
  updatedAt: number;
  bookmark: {
    colorHex: string;
    label: string;
    reminderHour: number | null;
    reminderMinute: number | null;
    armed: boolean;
  } | null;
}

/**
 * Single page (1..30) within a MonthBookModel.
 */
export class PageModel extends AbstractEntity {
  readonly monthIndex: number;
  readonly pageNumber: number;
  readonly note: TextNoteItem;
  #bookmark: ReminderBookmark | null;
  #priority: PriorityLevel;

  constructor(monthIndex: number, pageNumber: number, snapshot?: Partial<PageSnapshot>) {
    if (!Number.isInteger(monthIndex) || monthIndex < 0 || monthIndex > 11) {
      throw new InvalidBoundsError('monthIndex', monthIndex, 0, 11);
    }
    if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > 30) {
      throw new InvalidBoundsError('pageNumber', pageNumber, 1, 30);
    }

    const id = `m${String(monthIndex + 1).padStart(2, '0')}-p${String(pageNumber).padStart(2, '0')}`;
    const updatedAt = snapshot?.updatedAt ?? Date.now();
    super(id, updatedAt, updatedAt);

    this.monthIndex = monthIndex;
    this.pageNumber = pageNumber;
    this.note = new TextNoteItem({
      id: `${id}-note`,
      title: snapshot?.title ?? '',
      body: snapshot?.body ?? '',
      createdAt: updatedAt,
      updatedAt,
    });
    this.#bookmark = snapshot?.bookmark
      ? new ReminderBookmark({
          id: `${id}-bm`,
          colorHex: snapshot.bookmark.colorHex,
          label: snapshot.bookmark.label,
          reminderHour: snapshot.bookmark.reminderHour,
          reminderMinute: snapshot.bookmark.reminderMinute,
          armed: snapshot.bookmark.armed,
          createdAt: updatedAt,
          updatedAt,
        })
      : null;
    this.#priority = snapshot?.priority ?? 'none';
    this.validate();
  }

  get bookmark(): ReminderBookmark | null {
    return this.#bookmark;
  }

  setBookmark(bookmark: ReminderBookmark | null): void {
    this.#bookmark = bookmark ? bookmark.clone() : null;
    this.touch();
  }

  get priority(): PriorityLevel {
    return this.#priority;
  }

  set priority(level: PriorityLevel) {
    this.#priority = level;
    this.touch();
  }

  updateNote(title: string, body: string): void {
    this.note.update(title, body);
    const parsed = TextProcessor.parse(body);
    this.#priority = parsed.highestPriority;
    this.touch(this.note.updatedAt);
  }

  getChecklistItems(): ChecklistItem[] {
    return TextProcessor.parse(this.note.body).checklists.map(
      (c, idx) =>
        new ChecklistItem({
          id: `${this.id}-chk-${idx}`,
          text: c.text,
          checked: c.checked,
          lineIndex: c.lineIndex,
          updatedAt: this.updatedAt,
        })
    );
  }

  /**
   * Returns all polymorphic AbstractPageItem instances associated with this page.
   */
  getItems(): AbstractPageItem[] {
    const items: AbstractPageItem[] = [this.note];
    if (this.#bookmark) items.push(this.#bookmark);
    items.push(...this.getChecklistItems());
    return items;
  }

  isEmpty(): boolean {
    return this.note.isEmpty() && this.#bookmark === null;
  }

  hasContent(): boolean {
    return !this.note.isEmpty();
  }

  validate(): void {
    if (!Number.isInteger(this.monthIndex) || this.monthIndex < 0 || this.monthIndex > 11) {
      throw new InvalidBoundsError('monthIndex', this.monthIndex, 0, 11);
    }
    if (!Number.isInteger(this.pageNumber) || this.pageNumber < 1 || this.pageNumber > 30) {
      throw new InvalidBoundsError('pageNumber', this.pageNumber, 1, 30);
    }
    this.note.validate();
    this.#bookmark?.validate();
  }

  toSnapshot(): PageSnapshot {
    return {
      monthIndex: this.monthIndex,
      pageNumber: this.pageNumber,
      title: this.note.title,
      body: this.note.body,
      priority: this.#priority,
      updatedAt: this.updatedAt,
      bookmark: this.#bookmark
        ? {
            colorHex: this.#bookmark.colorHex,
            label: this.#bookmark.label,
            reminderHour: this.#bookmark.reminderHour,
            reminderMinute: this.#bookmark.reminderMinute,
            armed: this.#bookmark.armed,
          }
        : null,
    };
  }

  applySnapshot(snap: PageSnapshot): void {
    this.note.update(snap.title, snap.body, snap.updatedAt);
    this.#priority = snap.priority;
    this.#bookmark = snap.bookmark
      ? new ReminderBookmark({
          id: `${this.id}-bm`,
          colorHex: snap.bookmark.colorHex,
          label: snap.bookmark.label,
          reminderHour: snap.bookmark.reminderHour,
          reminderMinute: snap.bookmark.reminderMinute,
          armed: snap.bookmark.armed,
          updatedAt: snap.updatedAt,
        })
      : null;
    this.touch(snap.updatedAt);
  }

  clone(): PageModel {
    return new PageModel(this.monthIndex, this.pageNumber, this.toSnapshot());
  }
}
