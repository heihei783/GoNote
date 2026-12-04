import initSqlJs from 'sql.js';
import type { Database, SqlValue as SqlJsValue } from 'sql.js';
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url';
import { createSerialQueue, type SqliteLike, type SqlValue } from '../sql';

/**
 * Browser driver: sql.js (the upstream SQLite compiled to WebAssembly).
 *
 * This exists so `npm run dev` and the PWA path behave like the phone build:
 * same schema, same SQL, same repository code. The whole database is a byte
 * blob persisted in IndexedDB, so every write schedules a debounced
 * `db.export()` — fine for development and small vaults, but the native driver
 * is the one used on device, where SQLite owns the file and only dirty pages
 * are written.
 */

const IDB_NAME = 'gonote-web';
const IDB_STORE = 'kv';
const BYTES_KEY = 'sqlite-bytes';
const PERSIST_DEBOUNCE_MS = 300;

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(IDB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB open failed'));
  });
}

async function idbGet<T>(key: string): Promise<T | undefined> {
  const db = await openIdb();
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const request = tx.objectStore(IDB_STORE).get(key);
      request.onsuccess = () => resolve(request.result as T | undefined);
      request.onerror = () => reject(request.error ?? new Error('IndexedDB read failed'));
    });
  } finally {
    db.close();
  }
}

async function idbSet(key: string, value: unknown): Promise<void> {
  const db = await openIdb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB write failed'));
    });
  } finally {
    db.close();
  }
}

export async function createWasmDriver(): Promise<SqliteLike> {
  const SQL = await initSqlJs({ locateFile: () => wasmUrl });
  const stored = await idbGet<ArrayBuffer | Uint8Array>(BYTES_KEY);
  const db: Database = new SQL.Database(toBytes(stored));

  const serial = createSerialQueue();
  let flushTimer: ReturnType<typeof setTimeout> | null = null;

  const flush = async () => {
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    await idbSet(BYTES_KEY, db.export());
  };

  const scheduleFlush = () => {
    if (flushTimer) clearTimeout(flushTimer);
    flushTimer = setTimeout(() => {
      flushTimer = null;
      void flush();
    }, PERSIST_DEBOUNCE_MS);
  };

  // Losing the last write when the tab is closed would be very confusing during
  // development, so flush synchronously-ish on page hide.
  const onHide = () => {
    if (flushTimer) {
      flushTimer = null;
      void flush();
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') onHide();
    });
  }

  return {
    kind: 'wasm',

    exec: (sql) =>
      serial(async () => {
        db.exec(sql);
        scheduleFlush();
      }),

    all: <T>(sql: string, params: readonly SqlValue[] = []) =>
      serial(async () => {
        const statement = db.prepare(sql);
        try {
          statement.bind([...params] as SqlJsValue[]);
          const rows: T[] = [];
          while (statement.step()) {
            rows.push(statement.getAsObject() as unknown as T);
          }
          return rows;
        } finally {
          statement.free();
        }
      }),

    run: (sql, params = []) =>
      serial(async () => {
        db.run(sql, [...params] as SqlJsValue[]);
        scheduleFlush();
      }),

    close: () =>
      serial(async () => {
        await flush();
        if (typeof window !== 'undefined') {
          window.removeEventListener('pagehide', onHide);
        }
        db.close();
      }),
  };
}

function toBytes(stored: ArrayBuffer | Uint8Array | undefined): Uint8Array | undefined {
  if (!stored) return undefined;
  if (stored instanceof Uint8Array) return stored;
  return new Uint8Array(stored);
}
