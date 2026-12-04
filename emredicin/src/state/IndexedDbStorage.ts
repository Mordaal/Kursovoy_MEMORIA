import { AlmanacSnapshot, SupportedLocale } from '@folio12/almanac-core';

const DB_NAME = 'folio12_almanac_db';
const DB_VERSION = 1;
const STORE_NAME = 'snapshots';
const LS_PREFIX = 'folio12_snapshot_';
const LS_LOCALE_KEY = 'folio12_locale';

/**
 * Automatic IndexedDB persistence layer with seamless localStorage fallback.
 */
export class IndexedDbStorage {
  #dbPromise: Promise<IDBDatabase | null> | null = null;

  #openDb(): Promise<IDBDatabase | null> {
    if (this.#dbPromise) return this.#dbPromise;
    if (typeof indexedDB === 'undefined') {
      this.#dbPromise = Promise.resolve(null);
      return this.#dbPromise;
    }

    this.#dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });

    return this.#dbPromise;
  }

  async loadSnapshot(year: number): Promise<AlmanacSnapshot | null> {
    const key = `year-${year}`;
    const db = await this.#openDb();

    if (db) {
      try {
        const result = await new Promise<AlmanacSnapshot | null>((resolve) => {
          const tx = db.transaction(STORE_NAME, 'readonly');
          const store = tx.objectStore(STORE_NAME);
          const req = store.get(key);
          req.onsuccess = () => resolve((req.result as AlmanacSnapshot) ?? null);
          req.onerror = () => resolve(null);
        });
        if (result) return result;
      } catch {
        // Fallback to localStorage below
      }
    }

    try {
      const raw = localStorage.getItem(`${LS_PREFIX}${year}`);
      if (!raw) return null;
      return JSON.parse(raw) as AlmanacSnapshot;
    } catch {
      return null;
    }
  }

  async saveSnapshot(snapshot: AlmanacSnapshot): Promise<void> {
    const key = `year-${snapshot.year}`;
    try {
      localStorage.setItem(`${LS_PREFIX}${snapshot.year}`, JSON.stringify(snapshot));
    } catch {
      // Ignore quota errors if IndexedDB handles persistence
    }

    const db = await this.#openDb();
    if (!db) return;

    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.put(snapshot, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  async clearSnapshot(year: number): Promise<void> {
    const key = `year-${year}`;
    try {
      localStorage.removeItem(`${LS_PREFIX}${year}`);
    } catch {
      // Ignore
    }

    const db = await this.#openDb();
    if (!db) return;

    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  loadLocale(): SupportedLocale | null {
    try {
      const val = localStorage.getItem(LS_LOCALE_KEY);
      if (val === 'en' || val === 'ru' || val === 'tr') return val;
      return null;
    } catch {
      return null;
    }
  }

  saveLocale(locale: SupportedLocale): void {
    try {
      localStorage.setItem(LS_LOCALE_KEY, locale);
    } catch {
      // Ignore
    }
  }
}
