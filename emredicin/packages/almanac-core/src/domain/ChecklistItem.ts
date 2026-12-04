import { AbstractPageItem } from './AbstractPageItem';
import { AlmanacValidationError } from './AbstractEntity';

export interface ChecklistItemData {
  id: string;
  text: string;
  checked: boolean;
  lineIndex: number;
  createdAt?: number;
  updatedAt?: number;
}

/**
 * Parsed inline checklist task ([ ] / [x]) inheriting from AbstractPageItem.
 */
export class ChecklistItem extends AbstractPageItem {
  readonly kind = 'checklist' as const;

  #text: string;
  #checked: boolean;
  #lineIndex: number;

  constructor(data: ChecklistItemData) {
    super(data.id, data.createdAt, data.updatedAt);
    this.#text = data.text.trim();
    this.#checked = Boolean(data.checked);
    this.#lineIndex = data.lineIndex;
    this.validate();
  }

  get text(): string {
    return this.#text;
  }

  get checked(): boolean {
    return this.#checked;
  }

  get lineIndex(): number {
    return this.#lineIndex;
  }

  toggle(): void {
    this.#checked = !this.#checked;
    this.touch();
  }

  validate(): void {
    if (this.#lineIndex < 0 || !Number.isInteger(this.#lineIndex)) {
      throw new AlmanacValidationError(`Invalid checklist lineIndex: ${this.#lineIndex}`);
    }
  }

  isEmpty(): boolean {
    return this.#text.length === 0;
  }

  getSummary(_locale: string): string {
    return `${this.#checked ? '[x]' : '[ ]'} ${this.#text}`;
  }

  matchesQuery(regex: RegExp): boolean {
    regex.lastIndex = 0;
    return regex.test(this.#text);
  }

  clone(): ChecklistItem {
    return new ChecklistItem({
      id: this.id,
      text: this.#text,
      checked: this.#checked,
      lineIndex: this.#lineIndex,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    });
  }
}
