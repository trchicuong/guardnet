const DB_NAME = 'guardnet-db';
const DB_VERSION = 1;
const STORE_NAME = 'threat_feeds';
const ACTIVE_BLOOM_KEY = 'active_bloom';

export interface StoredBloomRecord {
  key: string;
  version: string;
  sha256: string;
  entryCount: number;
  syncedAt: number;
  sources?: string[];
  buffer: ArrayBuffer;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function readSyncedBloom(): Promise<StoredBloomRecord | null> {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(ACTIVE_BLOOM_KEY);
      req.onsuccess = () => resolve((req.result as StoredBloomRecord | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error('Failed to read IndexedDB bloom'));
    });
  } finally {
    db.close();
  }
}

export async function writeSyncedBloom(record: Omit<StoredBloomRecord, 'key'>): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put({ key: ACTIVE_BLOOM_KEY, ...record });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to write IndexedDB bloom'));
    });
  } finally {
    db.close();
  }
}
