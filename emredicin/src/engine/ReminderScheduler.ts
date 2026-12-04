import {
  LocalizationService,
  LoggerService,
  MONTHS_METADATA,
  ReminderTriggerPayload,
  TextProcessor,
} from '@folio12/almanac-core';
import { AlmanacStore } from '../state/AlmanacStore';

/**
 * Real-time 1-second Observer scheduler checking armed ReminderBookmarks
 * and inline @HH:MM reminder times across the active year.
 */
export class ReminderScheduler {
  readonly #store: AlmanacStore;
  readonly #logger: LoggerService;
  readonly #firedKeys = new Set<string>();
  #timerId: number | null = null;

  constructor(store: AlmanacStore) {
    this.#store = store;
    this.#logger = LoggerService.getInstance();
  }

  start(): void {
    if (this.#timerId !== null) return;
    this.#timerId = window.setInterval(() => this.#tick(), 1000);
  }

  stop(): void {
    if (this.#timerId !== null) {
      window.clearInterval(this.#timerId);
      this.#timerId = null;
    }
  }

  async requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
    if (typeof Notification === 'undefined') return 'unsupported';
    if (Notification.permission === 'granted') return 'granted';
    try {
      const result = await Notification.requestPermission();
      this.#logger.info('Reminder', `Web Notification permission: ${result}.`);
      return result;
    } catch {
      return 'denied';
    }
  }

  getNotificationPermission(): NotificationPermission | 'unsupported' {
    if (typeof Notification === 'undefined') return 'unsupported';
    return Notification.permission;
  }

  /**
   * Immediately demonstrates the full live reminder notification pipeline for a page.
   */
  triggerTestAlert(monthIndex: number, pageNumber: number): void {
    const page = this.#store.getPage(monthIndex, pageNumber);
    const bm = page.bookmark;
    const now = new Date();
    const fallbackTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    const payload: ReminderTriggerPayload = {
      year: this.#store.year,
      monthIndex,
      pageNumber,
      colorHex: bm?.colorHex ?? '#1F3FB0',
      label: bm?.label || LocalizationService.getInstance().t('alert.heading'),
      pageTitle: page.note.title.trim() || page.note.getSummary(LocalizationService.getInstance().locale),
      timeStr: bm?.getFormattedTime() ?? fallbackTime,
      isTest: true,
    };

    this.#dispatchAlert(payload);
  }

  #tick(): void {
    const now = new Date();
    if (now.getFullYear() !== this.#store.year) return;

    const monthIndex = now.getMonth();
    const dayOfMonth = now.getDate();
    if (dayOfMonth < 1 || dayOfMonth > 30) return;

    const hour = now.getHours();
    const minute = now.getMinutes();
    const timeStr = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
    const dateKeyBase = `${now.getFullYear()}-${String(monthIndex + 1).padStart(2, '0')}-${String(dayOfMonth).padStart(2, '0')} ${timeStr}`;

    const page = this.#store.getPage(monthIndex, dayOfMonth);
    const bm = page.bookmark;
    if (!bm || !bm.armed) return;

    const matchesBookmarkTime = bm.reminderHour === hour && bm.reminderMinute === minute;
    const parsedTimes = TextProcessor.parse(page.note.body).times;
    const matchesInlineTime = parsedTimes.some((t) => t.hour === hour && t.minute === minute);

    if (!matchesBookmarkTime && !matchesInlineTime) return;

    const dedupeKey = `${dateKeyBase}:m${monthIndex}:p${dayOfMonth}`;
    if (this.#firedKeys.has(dedupeKey)) return;
    this.#firedKeys.add(dedupeKey);

    this.#dispatchAlert({
      year: this.#store.year,
      monthIndex,
      pageNumber: dayOfMonth,
      colorHex: bm.colorHex,
      label: bm.label || LocalizationService.getInstance().t('alert.heading'),
      pageTitle: page.note.title.trim() || page.note.getSummary(LocalizationService.getInstance().locale),
      timeStr,
      isTest: false,
    });
  }

  #dispatchAlert(payload: ReminderTriggerPayload): void {
    const locale = LocalizationService.getInstance().locale;
    const monthName = MONTHS_METADATA[payload.monthIndex].names[locale];

    this.#store.bus.emit('reminder:triggered', payload);
    this.#logger.info(
      'Reminder',
      `Triggered${payload.isTest ? ' [TEST]' : ''} ${payload.colorHex} alert for ${monthName} P${String(payload.pageNumber).padStart(2, '0')} at ${payload.timeStr}.`
    );

    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try {
        new Notification(`Memoria — ${payload.label}`, {
          body: `${monthName} · Page ${String(payload.pageNumber).padStart(2, '0')} (${payload.timeStr}) — ${payload.pageTitle}`,
        });
      } catch {
        // Ignore restricted iframe notification contexts
      }
    }
  }
}
