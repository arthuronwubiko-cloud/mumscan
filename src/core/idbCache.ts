const DB_NAME = 'mumscan_db_v1';
const DB_VERSION = 1;
const STORE_PRODUCTS = 'products';
const STORE_TRANSLATIONS = 'translations';
const STORE_KV = 'kv';

const MAX_IDB_PRODUCTS = 50_000;
const MAX_IDB_TRANSLATIONS = 10_000;

export interface StorageStatus {
  engine: 'IndexedDB' | 'localStorage' | 'Memory';
  persisted: boolean;
  usedBytes?: number;
  quotaBytes?: number;
  cachedProductsCount: number;
}

interface ProductRow<T = unknown> {
  code: string;
  data: T;
  updatedAt: number;
}

interface TranslationRow {
  key: string;
  value: string;
  updatedAt: number;
}

interface KvRow<T = unknown> {
  key: string;
  value: T;
  updatedAt: number;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;
let persistenceRequested = false;

export function isIndexedDbAvailable(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
  } catch {
    return false;
  }
}

async function requestPersistentStorageOnce(): Promise<void> {
  if (persistenceRequested) return;
  persistenceRequested = true;
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      await navigator.storage.persist();
    }
  } catch {
    // Ignore permission / private-mode restrictions across browsers
  }
}

function openDatabase(): Promise<IDBDatabase | null> {
  if (!isIndexedDbAvailable()) {
    return Promise.resolve(null);
  }
  if (dbPromise) {
    return dbPromise;
  }

  dbPromise = new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);

      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_PRODUCTS)) {
          const store = db.createObjectStore(STORE_PRODUCTS, { keyPath: 'code' });
          store.createIndex('updatedAt', 'updatedAt', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_TRANSLATIONS)) {
          const store = db.createObjectStore(STORE_TRANSLATIONS, { keyPath: 'key' });
          store.createIndex('updatedAt', 'updatedAt', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_KV)) {
          db.createObjectStore(STORE_KV, { keyPath: 'key' });
        }
      };

      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };

      req.onerror = () => {
        dbPromise = null;
        resolve(null);
      };

      req.onblocked = () => {
        resolve(null);
      };
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });

  return dbPromise;
}

async function trimStoreIfNeeded(
  db: IDBDatabase,
  storeName: string,
  maxEntries: number,
): Promise<void> {
  try {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const countReq = store.count();

    await new Promise<void>((resolve) => {
      countReq.onsuccess = () => {
        const excess = countReq.result - maxEntries;
        if (excess <= 0 || !store.indexNames.contains('updatedAt')) {
          resolve();
          return;
        }
        const index = store.index('updatedAt');
        let deleted = 0;
        const cursorReq = index.openCursor();
        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (!cursor || deleted >= excess) {
            resolve();
            return;
          }
          cursor.delete();
          deleted += 1;
          cursor.continue();
        };
        cursorReq.onerror = () => resolve();
      };
      countReq.onerror = () => resolve();
    });
  } catch {
    // Ignore background trim failures
  }
}

export async function idbGetProduct<T>(code: string): Promise<T | null> {
  const db = await openDatabase();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PRODUCTS, 'readonly');
      const req = tx.objectStore(STORE_PRODUCTS).get(code);
      req.onsuccess = () => {
        const row = req.result as ProductRow<T> | undefined;
        resolve(row?.data ?? null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function idbSetProduct<T>(code: string, data: T): Promise<void> {
  void requestPersistentStorageOnce();
  const db = await openDatabase();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_PRODUCTS, 'readwrite');
      const row: ProductRow<T> = { code, data, updatedAt: Date.now() };
      tx.objectStore(STORE_PRODUCTS).put(row);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });

  if (Math.random() < 0.05) {
    void trimStoreIfNeeded(db, STORE_PRODUCTS, MAX_IDB_PRODUCTS);
  }
}

export async function idbGetTranslation(key: string): Promise<string | null> {
  const db = await openDatabase();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_TRANSLATIONS, 'readonly');
      const req = tx.objectStore(STORE_TRANSLATIONS).get(key);
      req.onsuccess = () => {
        const row = req.result as TranslationRow | undefined;
        resolve(row?.value ?? null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function idbSetTranslation(key: string, value: string): Promise<void> {
  const db = await openDatabase();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_TRANSLATIONS, 'readwrite');
      const row: TranslationRow = { key, value, updatedAt: Date.now() };
      tx.objectStore(STORE_TRANSLATIONS).put(row);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });

  if (Math.random() < 0.05) {
    void trimStoreIfNeeded(db, STORE_TRANSLATIONS, MAX_IDB_TRANSLATIONS);
  }
}

export async function idbGetKv<T>(key: string): Promise<T | null> {
  const db = await openDatabase();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_KV, 'readonly');
      const req = tx.objectStore(STORE_KV).get(key);
      req.onsuccess = () => {
        const row = req.result as KvRow<T> | undefined;
        resolve(row?.value ?? null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function idbSetKv<T>(key: string, value: T): Promise<void> {
  const db = await openDatabase();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_KV, 'readwrite');
      const row: KvRow<T> = { key, value, updatedAt: Date.now() };
      tx.objectStore(STORE_KV).put(row);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function idbCountProducts(): Promise<number> {
  const db = await openDatabase();
  if (!db) return 0;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PRODUCTS, 'readonly');
      const req = tx.objectStore(STORE_PRODUCTS).count();
      req.onsuccess = () => resolve(req.result || 0);
      req.onerror = () => resolve(0);
    } catch {
      resolve(0);
    }
  });
}

export async function clearOfflineCaches(): Promise<void> {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem('mumscan_product_cache_v2');
      window.localStorage.removeItem('mumscan_translations_v1');
    }
  } catch {
    // Ignore localStorage cleanup errors
  }

  const db = await openDatabase();
  if (!db) return;

  await Promise.all([
    new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_PRODUCTS, 'readwrite');
        tx.objectStore(STORE_PRODUCTS).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    }),
    new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_TRANSLATIONS, 'readwrite');
        tx.objectStore(STORE_TRANSLATIONS).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    }),
  ]);
}

function hasLocalStorage(): boolean {
  try {
    return typeof window !== 'undefined' && Boolean(window.localStorage);
  } catch {
    return false;
  }
}

export async function getStorageStatus(): Promise<StorageStatus> {
  const db = await openDatabase();
  const cachedProductsCount = await idbCountProducts();

  let fallbackProductCount = 0;
  if (hasLocalStorage()) {
    try {
      const raw = window.localStorage.getItem('mumscan_product_cache_v2');
      if (raw) {
        fallbackProductCount = Object.keys(JSON.parse(raw) as Record<string, unknown>).length;
      }
    } catch {
      fallbackProductCount = 0;
    }
  }

  let persisted = false;
  let usedBytes: number | undefined;
  let quotaBytes: number | undefined;

  try {
    if (typeof navigator !== 'undefined' && navigator.storage) {
      if (navigator.storage.persisted) {
        persisted = await navigator.storage.persisted();
      }
      if (navigator.storage.estimate) {
        const estimate = await navigator.storage.estimate();
        if (typeof estimate.usage === 'number') usedBytes = estimate.usage;
        if (typeof estimate.quota === 'number') quotaBytes = estimate.quota;
      }
    }
  } catch {
    // Estimate API may be restricted in private browsing / older Safari
  }

  return {
    engine: db ? 'IndexedDB' : hasLocalStorage() ? 'localStorage' : 'Memory',
    persisted,
    usedBytes,
    quotaBytes,
    cachedProductsCount: Math.max(cachedProductsCount, fallbackProductCount),
  };
}
