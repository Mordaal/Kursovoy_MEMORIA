export type LogLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';

export interface LogEntry {
  readonly id: number;
  readonly timestamp: number;
  readonly level: LogLevel;
  readonly scope: string;
  readonly message: string;
}

export type LogListener = (entry: LogEntry) => void;

/**
 * Singleton ring-buffer structured logger (DEBUG / INFO / WARN / ERROR).
 */
export class LoggerService {
  static #instance: LoggerService | null = null;

  readonly #capacity: number;
  readonly #entries: LogEntry[] = [];
  readonly #listeners = new Set<LogListener>();
  #nextId = 1;

  private constructor(capacity: number = 250) {
    this.#capacity = capacity;
  }

  static getInstance(): LoggerService {
    if (!LoggerService.#instance) {
      LoggerService.#instance = new LoggerService(250);
    }
    return LoggerService.#instance;
  }

  static resetForTests(capacity: number = 250): LoggerService {
    LoggerService.#instance = new LoggerService(capacity);
    return LoggerService.#instance;
  }

  log(level: LogLevel, scope: string, message: string): LogEntry {
    const entry: LogEntry = {
      id: this.#nextId++,
      timestamp: Date.now(),
      level,
      scope,
      message,
    };
    this.#entries.push(entry);
    if (this.#entries.length > this.#capacity) {
      this.#entries.shift();
    }
    for (const listener of this.#listeners) {
      listener(entry);
    }
    return entry;
  }

  debug(scope: string, message: string): LogEntry {
    return this.log('DEBUG', scope, message);
  }

  info(scope: string, message: string): LogEntry {
    return this.log('INFO', scope, message);
  }

  warn(scope: string, message: string): LogEntry {
    return this.log('WARN', scope, message);
  }

  error(scope: string, message: string): LogEntry {
    return this.log('ERROR', scope, message);
  }

  getEntries(filter?: LogLevel | 'ALL'): readonly LogEntry[] {
    if (!filter || filter === 'ALL') {
      return [...this.#entries];
    }
    return this.#entries.filter((e) => e.level === filter);
  }

  subscribe(listener: LogListener): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  clear(): void {
    this.#entries.length = 0;
  }

  exportText(): string {
    return this.#entries
      .map((e) => {
        const iso = new Date(e.timestamp).toISOString();
        return `[${iso}] [${e.level.padEnd(5, ' ')}] [${e.scope}] ${e.message}`;
      })
      .join('\n');
  }
}
