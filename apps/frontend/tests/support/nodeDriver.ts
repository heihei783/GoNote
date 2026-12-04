import { DatabaseSync } from 'node:sqlite';
import type { SqliteLike, SqlValue } from '../../src/data/sql';

/**
 * Test driver backed by Node's built-in SQLite.
 *
 * The production drivers are Capacitor (device) and sql.js (browser); this one
 * exists so the very same `schema.sql` and `LocalVault` SQL can be executed in
 * CI under a real SQLite engine instead of a stub.
 */
export function createNodeDriver(): SqliteLike {
  const db = new DatabaseSync(':memory:');

  return {
    kind: 'node',

    async exec(sql: string): Promise<void> {
      db.exec(sql);
    },

    async all<T>(sql: string, params: readonly SqlValue[] = []): Promise<T[]> {
      const statement = db.prepare(sql);
      return statement.all(...params) as T[];
    },

    async run(sql: string, params: readonly SqlValue[] = []): Promise<void> {
      const statement = db.prepare(sql);
      statement.run(...params);
    },

    async close(): Promise<void> {
      db.close();
    },
  };
}
