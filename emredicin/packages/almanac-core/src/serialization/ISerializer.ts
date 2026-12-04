import { PageSnapshot } from '../domain/PageModel';

export interface AlmanacSnapshot {
  version: 1;
  year: number;
  exportedAt: number;
  pages: PageSnapshot[];
}

export class SerializationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SerializationError';
  }
}

export class BinarySerializationError extends SerializationError {
  constructor(message: string) {
    super(message);
    this.name = 'BinarySerializationError';
  }
}

export class JsonSerializationError extends SerializationError {
  constructor(message: string) {
    super(message);
    this.name = 'JsonSerializationError';
  }
}

/**
 * Strategy interface for interchangeable Almanac persistence formats.
 */
export interface ISerializer<TData, TOutput> {
  readonly formatName: string;
  readonly fileExtension: string;
  readonly mimeType: string;
  serialize(data: TData): TOutput;
  deserialize(raw: TOutput): TData;
}

/**
 * Abstract base class sharing snapshot validation across serialization strategies.
 */
export abstract class AbstractSerializer<TOutput> implements ISerializer<AlmanacSnapshot, TOutput> {
  abstract readonly formatName: string;
  abstract readonly fileExtension: string;
  abstract readonly mimeType: string;

  abstract serialize(data: AlmanacSnapshot): TOutput;
  abstract deserialize(raw: TOutput): AlmanacSnapshot;

  protected validateSnapshot(data: AlmanacSnapshot): void {
    if (!data || typeof data !== 'object') {
      throw new SerializationError('Snapshot must be an object.');
    }
    if (data.version !== 1) {
      throw new SerializationError(`Unsupported snapshot version: ${String(data.version)}`);
    }
    if (!Number.isInteger(data.year) || data.year < 1970 || data.year > 9999) {
      throw new SerializationError(`Invalid year: ${String(data.year)}`);
    }
    if (!Array.isArray(data.pages)) {
      throw new SerializationError('Snapshot pages must be an array.');
    }
  }
}
