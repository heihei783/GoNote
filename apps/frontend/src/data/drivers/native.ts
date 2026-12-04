import { createSerialQueue, type SqliteLike, type SqlValue } from '../sql';

/**
 * Android / iOS driver: the real SQLite file inside the app sandbox.
 *
 * The plugin is imported dynamically so the web bundle never pays for it, and
 * so a browser build cannot fail at import time on a plugin that has no web
 * implementation registered.
 */

interface PluginQueryResult {
  values?: unknown;
}

interface PluginConnection {
  open(): Promise<void>;
  close(): Promise<void>;
  execute(statements: string, transaction?: boolean): Promise<unknown>;
  query(statement: string, values?: unknown[]): Promise<PluginQueryResult>;
  run(statement: string, values?: unknown[], transaction?: boolean): Promise<unknown>;
}

const DATABASE = 'gonote';
const READONLY = false;
const MODE = 'no-encryption';
const VERSION = 1;

export async function createNativeDriver(database: string = DATABASE): Promise<SqliteLike> {
  const plugin = await import('@capacitor-community/sqlite');
  const connection = new plugin.SQLiteConnection(plugin.CapacitorSQLite);

  // Reuse an open connection (hot reload, WebView restart) instead of failing
  // with "connection already exists".
  let db: PluginConnection;
  const existing = await connection.isConnection(database, READONLY);
  if (existing.result) {
    db = (await connection.retrieveConnection(database, READONLY)) as unknown as PluginConnection;
  } else {
    db = (await connection.createConnection(
      database,
      false,
      MODE,
      VERSION,
      READONLY,
    )) as unknown as PluginConnection;
  }
  await db.open();

  const serial = createSerialQueue();

  return {
    kind: 'native',

    exec: (sql) =>
      serial(async () => {
        // Disable plugin-level auto-transaction so explicit BEGIN/COMMIT/ROLLBACK and PRAGMAs work natively.
        await db.execute(sql, false);
      }),

    all: <T>(sql: string, params: readonly SqlValue[] = []) =>
      serial(async () => {
        const result = await db.query(sql, [...params]);
        const values = (result?.values ?? []) as unknown[];
        if (values.length === 0) return [] as T[];

        const first = values[0];
        if (Array.isArray(first)) {
          // Some plugin versions return positional arrays. There is no portable
          // way to recover column names here, so fail loudly rather than
          // silently returning rows keyed by index.
          throw new Error(
            '[gonote] SQLite plugin returned positional rows; expected keyed rows.',
          );
        }
        return values as T[];
      }),

    run: (sql, params = []) =>
      serial(async () => {
        await db.run(sql, [...params], false);
      }),

    close: () =>
      serial(async () => {
        await db.close();
      }),
  };
}
