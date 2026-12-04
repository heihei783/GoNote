/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** `local` (default, on-device SQLite) or `remote` (talk to the Go API). */
  readonly VITE_STORAGE_MODE?: string;
  /** Set to `0` to skip creating the local demo account on first launch. */
  readonly VITE_SEED_DEMO?: string;
  /** Base URL for `VITE_STORAGE_MODE=remote`. */
  readonly VITE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
