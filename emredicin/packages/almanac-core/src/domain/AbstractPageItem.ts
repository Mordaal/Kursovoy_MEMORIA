import { AbstractEntity } from './AbstractEntity';

export type PageItemKind = 'note' | 'bookmark' | 'checklist';

/**
 * Polymorphic abstract base class for all items stored on or parsed from an Almanac page.
 */
export abstract class AbstractPageItem extends AbstractEntity {
  abstract readonly kind: PageItemKind;

  protected constructor(id: string, createdAt?: number, updatedAt?: number) {
    super(id, createdAt, updatedAt);
  }

  /**
   * Produces a localized short summary suitable for captions, search rows, or alert banners.
   */
  abstract getSummary(locale: string): string;

  /**
   * Tests whether this item matches a user-supplied regular expression.
   */
  abstract matchesQuery(regex: RegExp): boolean;

  /**
   * Returns whether the item carries meaningful user content.
   */
  abstract isEmpty(): boolean;
}
