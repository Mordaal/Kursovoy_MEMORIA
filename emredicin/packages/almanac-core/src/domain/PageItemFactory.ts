import { AbstractPageItem } from './AbstractPageItem';
import { TextNoteItem, TextNoteData } from './TextNoteItem';
import { ReminderBookmark, ReminderBookmarkData } from './ReminderBookmark';
import { ChecklistItem, ChecklistItemData } from './ChecklistItem';
import { AlmanacValidationError } from './AbstractEntity';

export type PageItemSpec =
  | ({ kind: 'note' } & TextNoteData)
  | ({ kind: 'bookmark' } & ReminderBookmarkData)
  | ({ kind: 'checklist' } & ChecklistItemData);

/**
 * Factory Method pattern for constructing validated polymorphic AbstractPageItem instances.
 */
export class PageItemFactory {
  static create(spec: PageItemSpec): AbstractPageItem {
    switch (spec.kind) {
      case 'note':
        return new TextNoteItem(spec);
      case 'bookmark':
        return new ReminderBookmark(spec);
      case 'checklist':
        return new ChecklistItem(spec);
      default: {
        const exhaustive: never = spec;
        throw new AlmanacValidationError(`Unsupported page item kind: ${String(exhaustive)}`);
      }
    }
  }

  static createBookmark(
    pageId: string,
    colorHex: string,
    label: string = '',
    reminderHour: number | null = null,
    reminderMinute: number | null = null,
    armed: boolean = false
  ): ReminderBookmark {
    return new ReminderBookmark({
      id: `${pageId}-bm`,
      colorHex,
      label,
      reminderHour,
      reminderMinute,
      armed,
    });
  }
}
