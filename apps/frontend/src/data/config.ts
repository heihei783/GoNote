/**
 * Build-time switches.
 *
 * `local`  -> the phone owns the data (default). SQLite file + media directory
 *             inside the app sandbox; the Go backend is not needed at all.
 * `remote` -> the original behaviour: axios calls against apps/backend.
 */
export type StorageMode = 'local' | 'remote';

const mode = import.meta.env.VITE_STORAGE_MODE;

export const STORAGE_MODE: StorageMode = mode === 'remote' ? 'remote' : 'local';

/** Demo account (`demo@gonote.app` / `demo123`) is created on first launch. */
export const SEED_DEMO = import.meta.env.VITE_SEED_DEMO !== '0';

export const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8080/api/v1';

export const DEMO_EMAIL = 'demo@gonote.app';
export const DEMO_PASSWORD = 'demo123';
