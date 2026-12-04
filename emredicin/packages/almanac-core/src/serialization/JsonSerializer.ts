import { AbstractSerializer, AlmanacSnapshot, JsonSerializationError } from './ISerializer';
import { HEX_COLOR_REGEX } from '../domain/ReminderBookmark';
import { PageSnapshot, PriorityLevel } from '../domain/PageModel';

const VALID_PRIORITIES = new Set<PriorityLevel>(['none', 'low', 'med', 'high']);

/**
 * Schema-validated JSON v1 serialization strategy.
 */
export class JsonSerializer extends AbstractSerializer<string> {
  readonly formatName = 'JSON';
  readonly fileExtension = '.json';
  readonly mimeType = 'application/json';

  serialize(data: AlmanacSnapshot): string {
    this.validateSnapshot(data);
    const normalized: AlmanacSnapshot = {
      version: 1,
      year: data.year,
      exportedAt: data.exportedAt || Date.now(),
      pages: data.pages.map((p) => this.#validatePage(p)),
    };
    return JSON.stringify(normalized, null, 2);
  }

  deserialize(raw: string): AlmanacSnapshot {
    if (typeof raw !== 'string' || raw.trim().length === 0) {
      throw new JsonSerializationError('JSON payload is empty.');
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      throw new JsonSerializationError(`Malformed JSON: ${(err as Error).message}`);
    }

    if (!parsed || typeof parsed !== 'object') {
      throw new JsonSerializationError('Root JSON value must be an object.');
    }

    const obj = parsed as Record<string, unknown>;
    if (obj.version !== 1) {
      throw new JsonSerializationError(`Unsupported JSON schema version: ${String(obj.version)}`);
    }
    if (typeof obj.year !== 'number' || !Number.isInteger(obj.year) || obj.year < 1970 || obj.year > 9999) {
      throw new JsonSerializationError(`Invalid year field: ${String(obj.year)}`);
    }
    if (!Array.isArray(obj.pages)) {
      throw new JsonSerializationError('Field "pages" must be an array.');
    }

    const pages: PageSnapshot[] = obj.pages.map((item, idx) => this.#validatePage(item, idx));
    return {
      version: 1,
      year: obj.year,
      exportedAt: typeof obj.exportedAt === 'number' ? obj.exportedAt : Date.now(),
      pages,
    };
  }

  #validatePage(raw: unknown, index?: number): PageSnapshot {
    const prefix = index !== undefined ? `pages[${index}]` : 'page';
    if (!raw || typeof raw !== 'object') {
      throw new JsonSerializationError(`${prefix} must be an object.`);
    }
    const p = raw as Record<string, unknown>;

    if (typeof p.monthIndex !== 'number' || !Number.isInteger(p.monthIndex) || p.monthIndex < 0 || p.monthIndex > 11) {
      throw new JsonSerializationError(`${prefix}.monthIndex must be an integer 0..11.`);
    }
    if (typeof p.pageNumber !== 'number' || !Number.isInteger(p.pageNumber) || p.pageNumber < 1 || p.pageNumber > 30) {
      throw new JsonSerializationError(`${prefix}.pageNumber must be an integer 1..30.`);
    }
    if (typeof p.title !== 'string' || typeof p.body !== 'string') {
      throw new JsonSerializationError(`${prefix}.title and body must be strings.`);
    }

    const priority = (typeof p.priority === 'string' ? p.priority : 'none') as PriorityLevel;
    if (!VALID_PRIORITIES.has(priority)) {
      throw new JsonSerializationError(`${prefix}.priority "${String(p.priority)}" is invalid.`);
    }

    const updatedAt = typeof p.updatedAt === 'number' && Number.isFinite(p.updatedAt) ? p.updatedAt : Date.now();

    let bookmark: PageSnapshot['bookmark'] = null;
    if (p.bookmark !== null && p.bookmark !== undefined) {
      if (typeof p.bookmark !== 'object') {
        throw new JsonSerializationError(`${prefix}.bookmark must be an object or null.`);
      }
      const bm = p.bookmark as Record<string, unknown>;
      const colorHex = typeof bm.colorHex === 'string' ? bm.colorHex.trim().toUpperCase() : '';
      if (!HEX_COLOR_REGEX.test(colorHex)) {
        throw new JsonSerializationError(`${prefix}.bookmark.colorHex "${String(bm.colorHex)}" is invalid.`);
      }
      const hour = bm.reminderHour === null || bm.reminderHour === undefined ? null : Number(bm.reminderHour);
      const minute = bm.reminderMinute === null || bm.reminderMinute === undefined ? null : Number(bm.reminderMinute);
      if (hour !== null && (!Number.isInteger(hour) || hour < 0 || hour > 23)) {
        throw new JsonSerializationError(`${prefix}.bookmark.reminderHour out of bounds.`);
      }
      if (minute !== null && (!Number.isInteger(minute) || minute < 0 || minute > 59)) {
        throw new JsonSerializationError(`${prefix}.bookmark.reminderMinute out of bounds.`);
      }
      bookmark = {
        colorHex,
        label: typeof bm.label === 'string' ? bm.label : '',
        reminderHour: hour,
        reminderMinute: minute,
        armed: Boolean(bm.armed),
      };
    }

    return {
      monthIndex: p.monthIndex,
      pageNumber: p.pageNumber,
      title: p.title,
      body: p.body,
      priority,
      updatedAt,
      bookmark,
    };
  }
}
