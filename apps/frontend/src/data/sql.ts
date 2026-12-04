/**
 * Minimal SQLite surface shared by every driver.
 *
 * Three drivers implement this interface so that exactly one SQL codebase
 * (schema.sql + vault.ts) runs everywhere:
 *
 *   native.ts  -> @capacitor-community/sqlite  (Android / iOS, production path)
 *   wasm.ts    -> sql.js                       (browser dev / PWA fallback)
 *   node.ts    -> node:sqlite                  (unit tests, only imported by tests/)
 *
 * Keeping the contract this small is deliberate: every driver call is a
 * single statement with positional parameters, so no driver-specific
 * statement batching or column-metadata API leaks into the repository layer.
 */

export type SqlValue = string | number | null;

export interface SqliteLike {
  /** Which backing engine this is; useful for diagnostics and telemetry. */
  readonly kind: 'native' | 'wasm' | 'node';
  /** Execute one or more statements that take no parameters (DDL, PRAGMA). */
  exec(sql: string): Promise<void>;
  /** Return every row of a parameterised SELECT as a plain object. */
  all<T>(sql: string, params?: readonly SqlValue[]): Promise<T[]>;
  /** Execute a single parameterised statement (INSERT/UPDATE/DELETE/COMMIT). */
  run(sql: string, params?: readonly SqlValue[]): Promise<void>;
  /** Flush (where applicable) and release the underlying database. */
  close(): Promise<void>;
}

/** RFC 4122 v4 identifier. `crypto.randomUUID` exists in WebView and Node 19+. */
export function newId(): string {
  const scope = globalThis.crypto;
  if (scope && typeof scope.randomUUID === 'function') {
    return scope.randomUUID();
  }
  // Fallback for an unusually old WebView: still a valid v4 shape.
  const bytes = new Uint8Array(16);
  scope.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * Timestamps are ISO-8601 UTC strings, which sort lexicographically — the same
 * property the backend relies on for `ORDER BY updated_at DESC`.
 */
export function nowIso(): string {
  return new Date().toISOString();
}

/**
 * Escape a user string for a `LIKE ? ESCAPE '\'` pattern.
 * Without this, typing `%` in the search box would match everything.
 */
export function escapeLike(input: string): string {
  return input.toLowerCase().replace(/[\\%_]/g, (char) => `\\${char}`);
}

/**
 * Flatten Quill HTML (or Markdown) into plain text.
 *
 * The backend searches notes with `content ILIKE '%x%'`, so searching for
 * "div" matches every note that contains markup. Mobile builds keep a derived
 * `content_text` column instead and search that, which is both correct and
 * cheaper than scanning rich-text markup.
 */
export function stripHtml(html: string): string {
  if (!html) return '';
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|blockquote|pre)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Serialise every driver call.
 *
 * SQLite (and sql.js) only tolerate one writer at a time, and the app issues
 * concurrent reads from several screens at once. Chaining the calls keeps
 * BEGIN/COMMIT pairs from interleaving across screens.
 */
export function createSerialQueue(): <T>(task: () => Promise<T>) => Promise<T> {
  let tail: Promise<unknown> = Promise.resolve();
  return <T>(task: () => Promise<T>): Promise<T> => {
    const next = tail.then(task, task);
    // Keep the chain alive even when a task rejects.
    tail = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  };
}
