import { AbstractPageItem } from './AbstractPageItem';
import { AlmanacValidationError } from './AbstractEntity';

export interface TextNoteData {
  id: string;
  title: string;
  body: string;
  createdAt?: number;
  updatedAt?: number;
}

/**
 * Concrete page note entry inheriting from AbstractPageItem.
 */
export class TextNoteItem extends AbstractPageItem {
  readonly kind = 'note' as const;

  #title: string;
  #body: string;

  constructor(data: TextNoteData) {
    super(data.id, data.createdAt, data.updatedAt);
    this.#title = data.title ?? '';
    this.#body = data.body ?? '';
    this.validate();
  }

  get title(): string {
    return this.#title;
  }

  set title(value: string) {
    if (value.length > 240) {
      throw new AlmanacValidationError('Note title exceeds maximum length of 240 characters.');
    }
    this.#title = value;
    this.touch();
  }

  get body(): string {
    return this.#body;
  }

  set body(value: string) {
    if (value.length > 65535) {
      throw new AlmanacValidationError('Note body exceeds maximum length of 65535 characters.');
    }
    this.#body = value;
    this.touch();
  }

  update(title: string, body: string, timestamp?: number): void {
    if (title.length > 240) {
      throw new AlmanacValidationError('Note title exceeds maximum length of 240 characters.');
    }
    if (body.length > 65535) {
      throw new AlmanacValidationError('Note body exceeds maximum length of 65535 characters.');
    }
    this.#title = title;
    this.#body = body;
    this.touch(timestamp);
  }

  validate(): void {
    if (this.#title.length > 240) {
      throw new AlmanacValidationError('Note title exceeds maximum length of 240 characters.');
    }
    if (this.#body.length > 65535) {
      throw new AlmanacValidationError('Note body exceeds maximum length of 65535 characters.');
    }
  }

  isEmpty(): boolean {
    return this.#title.trim().length === 0 && this.#body.trim().length === 0;
  }

  getSummary(locale: string): string {
    const cleanTitle = this.#title.trim();
    if (cleanTitle.length > 0) {
      return cleanTitle.length > 64 ? `${cleanTitle.slice(0, 61)}...` : cleanTitle;
    }
    const cleanBody = this.#body.replace(/\s+/g, ' ').trim();
    if (cleanBody.length > 0) {
      return cleanBody.length > 64 ? `${cleanBody.slice(0, 61)}...` : cleanBody;
    }
    if (locale.startsWith('ru')) return 'Пустая страница';
    if (locale.startsWith('tr')) return 'Boş sayfa';
    return 'Untitled page';
  }

  matchesQuery(regex: RegExp): boolean {
    regex.lastIndex = 0;
    if (regex.test(this.#title)) return true;
    regex.lastIndex = 0;
    return regex.test(this.#body);
  }

  clone(): TextNoteItem {
    return new TextNoteItem({
      id: this.id,
      title: this.#title,
      body: this.#body,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    });
  }
}
