import { AbstractPageItem } from './AbstractPageItem';
import { AlmanacValidationError, InvalidBoundsError, InvalidColorError } from './AbstractEntity';

export const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;

export const ARCHIVAL_SWATCHES = [
  { name: 'Cobalt', hex: '#1F3FB0' },
  { name: 'Vermilion', hex: '#C83E2B' },
  { name: 'Forest', hex: '#2B5B44' },
  { name: 'Ochre', hex: '#C58B2A' },
  { name: 'Plum', hex: '#6B3A6B' },
  { name: 'Ink', hex: '#141414' },
] as const;

export interface ReminderBookmarkData {
  id: string;
  colorHex: string;
  label?: string;
  reminderHour?: number | null;
  reminderMinute?: number | null;
  armed?: boolean;
  createdAt?: number;
  updatedAt?: number;
}

/**
 * Colored physical page bookmark with optional real-time reminder alarm.
 * Strictly encapsulates #colorHex with HEX validation and RGB conversion.
 */
export class ReminderBookmark extends AbstractPageItem {
  readonly kind = 'bookmark' as const;

  #colorHex!: string;
  #label: string;
  #reminderHour: number | null;
  #reminderMinute: number | null;
  #armed: boolean;

  constructor(data: ReminderBookmarkData) {
    super(data.id, data.createdAt, data.updatedAt);
    this.#label = (data.label ?? '').trim();
    this.#reminderHour = data.reminderHour ?? null;
    this.#reminderMinute = data.reminderMinute ?? null;
    this.#armed = Boolean(data.armed);
    this.colorHex = data.colorHex;
    this.validate();
  }

  get colorHex(): string {
    return this.#colorHex;
  }

  set colorHex(value: string) {
    const normalized = typeof value === 'string' ? value.trim().toUpperCase() : '';
    if (!HEX_COLOR_REGEX.test(normalized)) {
      throw new InvalidColorError(String(value));
    }
    this.#colorHex = normalized;
    this.touch();
  }

  get label(): string {
    return this.#label;
  }

  set label(value: string) {
    const trimmed = value.trim();
    if (trimmed.length > 80) {
      throw new AlmanacValidationError('Bookmark label exceeds maximum length of 80 characters.');
    }
    this.#label = trimmed;
    this.touch();
  }

  get reminderHour(): number | null {
    return this.#reminderHour;
  }

  get reminderMinute(): number | null {
    return this.#reminderMinute;
  }

  get armed(): boolean {
    return this.#armed;
  }

  set armed(value: boolean) {
    this.#armed = Boolean(value);
    this.touch();
  }

  setReminderTime(hour: number | null, minute: number | null): void {
    if (hour === null || minute === null) {
      this.#reminderHour = null;
      this.#reminderMinute = null;
      this.touch();
      return;
    }
    if (!Number.isInteger(hour) || hour < 0 || hour > 23) {
      throw new InvalidBoundsError('reminderHour', hour, 0, 23);
    }
    if (!Number.isInteger(minute) || minute < 0 || minute > 59) {
      throw new InvalidBoundsError('reminderMinute', minute, 0, 59);
    }
    this.#reminderHour = hour;
    this.#reminderMinute = minute;
    this.touch();
  }

  getFormattedTime(): string | null {
    if (this.#reminderHour === null || this.#reminderMinute === null) return null;
    return `${String(this.#reminderHour).padStart(2, '0')}:${String(this.#reminderMinute).padStart(2, '0')}`;
  }

  toRgbTuple(): [number, number, number] {
    const hex = this.#colorHex.slice(1);
    return [
      parseInt(hex.slice(0, 2), 16),
      parseInt(hex.slice(2, 4), 16),
      parseInt(hex.slice(4, 6), 16),
    ];
  }

  static rgbToHex(r: number, g: number, b: number): string {
    const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
    return (
      '#' +
      [clamp(r), clamp(g), clamp(b)]
        .map((c) => c.toString(16).padStart(2, '0'))
        .join('')
        .toUpperCase()
    );
  }

  validate(): void {
    if (!HEX_COLOR_REGEX.test(this.#colorHex)) {
      throw new InvalidColorError(this.#colorHex);
    }
    if (this.#label.length > 80) {
      throw new AlmanacValidationError('Bookmark label exceeds maximum length of 80 characters.');
    }
    if (this.#reminderHour !== null) {
      if (!Number.isInteger(this.#reminderHour) || this.#reminderHour < 0 || this.#reminderHour > 23) {
        throw new InvalidBoundsError('reminderHour', this.#reminderHour, 0, 23);
      }
    }
    if (this.#reminderMinute !== null) {
      if (!Number.isInteger(this.#reminderMinute) || this.#reminderMinute < 0 || this.#reminderMinute > 59) {
        throw new InvalidBoundsError('reminderMinute', this.#reminderMinute, 0, 59);
      }
    }
  }

  isEmpty(): boolean {
    return false;
  }

  getSummary(locale: string): string {
    const time = this.getFormattedTime();
    const base =
      this.#label ||
      (locale.startsWith('ru') ? 'Закладка' : locale.startsWith('tr') ? 'Ayraç' : 'Bookmark');
    if (time) {
      return `${base} · ${time}`;
    }
    return base;
  }

  matchesQuery(regex: RegExp): boolean {
    regex.lastIndex = 0;
    if (regex.test(this.#label)) return true;
    regex.lastIndex = 0;
    if (regex.test(this.#colorHex)) return true;
    const time = this.getFormattedTime();
    if (time) {
      regex.lastIndex = 0;
      if (regex.test(time)) return true;
    }
    return false;
  }

  clone(): ReminderBookmark {
    return new ReminderBookmark({
      id: this.id,
      colorHex: this.#colorHex,
      label: this.#label,
      reminderHour: this.#reminderHour,
      reminderMinute: this.#reminderMinute,
      armed: this.#armed,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    });
  }
}
