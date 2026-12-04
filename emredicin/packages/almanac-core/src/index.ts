export const ALMANAC_CORE_VERSION = '1.0.0';

// Math
export * from './math/ShelfMath';

// Domain
export * from './domain/AbstractEntity';
export * from './domain/AbstractPageItem';
export * from './domain/TextNoteItem';
export * from './domain/ReminderBookmark';
export * from './domain/ChecklistItem';
export * from './domain/PageModel';
export * from './domain/MonthBookModel';
export * from './domain/PageItemFactory';

// Patterns
export * from './patterns/EventBus';
export * from './patterns/CommandManager';
export * from './patterns/Commands';

// Serialization
export * from './serialization/ISerializer';
export * from './serialization/Crc32';
export * from './serialization/JsonSerializer';
export * from './serialization/BinarySerializer';

// RegExp & Search
export * from './regex/TextProcessor';
export * from './regex/SearchStrategies';

// Logging & i18n
export * from './logging/LoggerService';
export * from './i18n/LocalizationService';
