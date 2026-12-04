/**
 * Base domain validation errors and AbstractEntity demonstrating Abstraction & ES2022 Encapsulation.
 */

export class AlmanacValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AlmanacValidationError';
  }
}

export class InvalidColorError extends AlmanacValidationError {
  readonly invalidValue: string;

  constructor(value: string) {
    super(`Invalid HEX color "${value}". Expected format #RRGGBB.`);
    this.name = 'InvalidColorError';
    this.invalidValue = value;
  }
}

export class InvalidBoundsError extends AlmanacValidationError {
  constructor(field: string, value: number, min: number, max: number) {
    super(`Field "${field}" value ${value} is out of bounds [${min}, ${max}].`);
    this.name = 'InvalidBoundsError';
  }
}

export abstract class AbstractEntity {
  #id: string;
  #createdAt: number;
  #updatedAt: number;

  protected constructor(id: string, createdAt?: number, updatedAt?: number) {
    if (!id || id.trim().length === 0) {
      throw new AlmanacValidationError('Entity ID must be a non-empty string.');
    }
    const now = Date.now();
    this.#id = id.trim();
    this.#createdAt = typeof createdAt === 'number' && Number.isFinite(createdAt) ? createdAt : now;
    this.#updatedAt = typeof updatedAt === 'number' && Number.isFinite(updatedAt) ? updatedAt : this.#createdAt;
  }

  get id(): string {
    return this.#id;
  }

  get createdAt(): number {
    return this.#createdAt;
  }

  get updatedAt(): number {
    return this.#updatedAt;
  }

  protected touch(timestamp?: number): void {
    this.#updatedAt = typeof timestamp === 'number' && Number.isFinite(timestamp) ? timestamp : Date.now();
  }

  abstract validate(): void;
  abstract clone(): AbstractEntity;
}
