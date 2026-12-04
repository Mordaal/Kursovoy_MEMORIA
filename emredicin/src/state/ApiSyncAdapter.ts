import { AlmanacSnapshot, EventBus, LogEntry, LoggerService } from '@folio12/almanac-core';

/**
 * Optional non-blocking HTTP sync client for the companion Python FastAPI backend (/api/*).
 * Runs cleanly in standalone LOCAL mode with zero console errors when backend is not present.
 */
export class ApiSyncAdapter {
  readonly #baseUrl: string;
  readonly #bus: EventBus;
  readonly #logger: LoggerService;
  #connected = false;

  constructor(bus: EventBus, baseUrl: string = '/api') {
    this.#bus = bus;
    this.#baseUrl = baseUrl;
    this.#logger = LoggerService.getInstance();
  }

  get isConnected(): boolean {
    return this.#connected;
  }

  async probeHealth(): Promise<boolean> {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 1600);
    try {
      const res = await fetch(`${this.#baseUrl}/health`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      if (!res.ok) {
        this.#setConnected(false);
        return false;
      }
      const contentType = res.headers.get('content-type') ?? '';
      if (!contentType.includes('application/json')) {
        this.#setConnected(false);
        return false;
      }
      const payload = (await res.json()) as { status?: string; backend?: string };
      if (payload.status === 'standalone' || payload.backend === 'none') {
        this.#setConnected(false);
        this.#logger.debug('ApiSync', 'Running in standalone LOCAL storage mode.');
        return false;
      }
      this.#setConnected(true);
      this.#logger.info('ApiSync', 'Connected to companion Python FastAPI backend at /api.');
      return true;
    } catch {
      this.#setConnected(false);
      this.#logger.debug('ApiSync', 'No backend at /api; running in standalone LOCAL storage mode.');
      return false;
    } finally {
      window.clearTimeout(timer);
    }
  }

  async fetchSnapshot(year: number): Promise<AlmanacSnapshot | null> {
    if (!this.#connected) return null;
    try {
      const res = await fetch(`${this.#baseUrl}/almanac?year=${year}`, {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return null;
      return (await res.json()) as AlmanacSnapshot;
    } catch {
      return null;
    }
  }

  async pushSnapshot(snapshot: AlmanacSnapshot): Promise<void> {
    if (!this.#connected) return;
    try {
      await fetch(`${this.#baseUrl}/almanac`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(snapshot),
      });
    } catch {
      this.#logger.warn('ApiSync', 'Failed to sync snapshot to /api/almanac; saved locally.');
    }
  }

  async exportBinary(year: number): Promise<Uint8Array | null> {
    if (!this.#connected) return null;
    try {
      const res = await fetch(`${this.#baseUrl}/export/binary?year=${year}`);
      if (!res.ok) return null;
      return new Uint8Array(await res.arrayBuffer());
    } catch {
      return null;
    }
  }

  async pushLog(entry: LogEntry): Promise<void> {
    if (!this.#connected) return;
    try {
      await fetch(`${this.#baseUrl}/logs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(entry),
      });
    } catch {
      // Non-blocking best-effort
    }
  }

  #setConnected(connected: boolean): void {
    this.#connected = connected;
    this.#bus.emit('sync:status', {
      mode: connected ? 'api' : 'local',
      connected,
    });
  }
}
