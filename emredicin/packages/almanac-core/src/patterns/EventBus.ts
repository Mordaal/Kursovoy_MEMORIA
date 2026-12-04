import { PageSnapshot } from '../domain/PageModel';
import { LogEntry } from '../logging/LoggerService';

export interface ReminderTriggerPayload {
  year: number;
  monthIndex: number;
  pageNumber: number;
  colorHex: string;
  label: string;
  pageTitle: string;
  timeStr: string;
  isTest?: boolean;
}

export interface AlmanacEventMap {
  'book:changed': { monthIndex: number; direction: number };
  'page:updated': { monthIndex: number; pageNumber: number; snapshot: PageSnapshot };
  'bookmark:changed': { monthIndex: number; pageNumber: number };
  'almanac:reloaded': { year: number };
  'history:changed': { canUndo: boolean; canRedo: boolean };
  'locale:changed': { locale: string };
  'sync:status': { mode: 'local' | 'api'; connected: boolean };
  'reminder:triggered': ReminderTriggerPayload;
  'log:appended': LogEntry;
}

export type EventKey = keyof AlmanacEventMap;
export type EventHandler<K extends EventKey> = (payload: AlmanacEventMap[K]) => void;

/**
 * Typed Observer (Publish/Subscribe) EventBus for decoupled domain-to-UI reactivity.
 */
export class EventBus {
  readonly #listeners = new Map<EventKey, Set<EventHandler<never>>>();

  on<K extends EventKey>(event: K, handler: EventHandler<K>): () => void {
    let set = this.#listeners.get(event);
    if (!set) {
      set = new Set();
      this.#listeners.set(event, set);
    }
    set.add(handler as EventHandler<never>);
    return () => this.off(event, handler);
  }

  off<K extends EventKey>(event: K, handler: EventHandler<K>): void {
    const set = this.#listeners.get(event);
    if (!set) return;
    set.delete(handler as EventHandler<never>);
    if (set.size === 0) {
      this.#listeners.delete(event);
    }
  }

  emit<K extends EventKey>(event: K, payload: AlmanacEventMap[K]): void {
    const set = this.#listeners.get(event);
    if (!set) return;
    for (const handler of Array.from(set)) {
      (handler as EventHandler<K>)(payload);
    }
  }

  clear(): void {
    this.#listeners.clear();
  }
}
