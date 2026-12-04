-- GoNote local schema (SQLite).
--
-- Column set is intentionally isomorphic with apps/backend/migrations/*.sql so a
-- future sync engine can move rows between the phone and the Go API without
-- reshaping data. Two groups of columns are mobile-only:
--
--   deleted_at  soft delete, so a delete can be replayed to the server later
--   dirty       row has local changes that were never acknowledged upstream
--   version     per-row revision, used as an optimistic-lock token
--
-- Timestamps are ISO-8601 UTC TEXT (see data/sql.ts:nowIso) and sort correctly.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
    id            TEXT PRIMARY KEY,
    email         TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    password_salt TEXT,
    password_iter INTEGER,
    first_name    TEXT,
    last_name     TEXT,
    bio           TEXT,
    avatar_url    TEXT,            -- media storage key, resolved to a URL by the media store
    created_at    TEXT NOT NULL,
    updated_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS folders (
    id          TEXT PRIMARY KEY,
    user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name        TEXT NOT NULL,
    description TEXT,
    icon        TEXT,
    color       TEXT,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  TEXT,
    dirty       INTEGER NOT NULL DEFAULT 1,
    version     INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_folders_user ON folders(user_id, deleted_at);

CREATE TABLE IF NOT EXISTS tags (
    id         TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name       TEXT NOT NULL,
    color      TEXT,
    created_at TEXT NOT NULL,
    deleted_at TEXT,
    dirty      INTEGER NOT NULL DEFAULT 1,
    version    INTEGER NOT NULL DEFAULT 1
);

-- Case-insensitive uniqueness, and only among live tags: deleting a tag frees
-- its name for reuse. The backend only has UNIQUE(user_id, name) in raw SQL,
-- which AutoMigrate does not reproduce - this index closes that gap locally.
CREATE UNIQUE INDEX IF NOT EXISTS ux_tags_user_name
    ON tags(user_id, name COLLATE NOCASE)
    WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS notes (
    id           TEXT PRIMARY KEY,
    user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    folder_id    TEXT REFERENCES folders(id) ON DELETE SET NULL,
    title        TEXT NOT NULL,
    content      TEXT,
    content_text TEXT,           -- HTML-stripped copy used by search
    is_pinned    INTEGER NOT NULL DEFAULT 0,
    created_at   TEXT NOT NULL,
    updated_at   TEXT NOT NULL,
    deleted_at   TEXT,
    dirty        INTEGER NOT NULL DEFAULT 1,
    version      INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_notes_user ON notes(user_id, deleted_at);
CREATE INDEX IF NOT EXISTS idx_notes_folder ON notes(folder_id);
-- Covers the list query exactly: filter by owner, then pinned-first, newest-first.
CREATE INDEX IF NOT EXISTS idx_notes_list ON notes(user_id, deleted_at, is_pinned DESC, updated_at DESC);

CREATE TABLE IF NOT EXISTS note_tags (
    note_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
    tag_id  TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
    PRIMARY KEY (note_id, tag_id)
);

CREATE INDEX IF NOT EXISTS idx_note_tags_tag ON note_tags(tag_id);

CREATE TABLE IF NOT EXISTS note_images (
    id          TEXT PRIMARY KEY,
    note_id     TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
    storage_key TEXT NOT NULL,   -- path inside the media store, never a URL
    mime        TEXT,
    byte_size   INTEGER,
    created_at  TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_note_images_note ON note_images(note_id);

CREATE TABLE IF NOT EXISTS meta (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

-- ============================================================================
-- Accounting / Ledger Tables (v2)
-- All monetary amounts are stored as integer cents (BIGINT / INTEGER) to avoid
-- floating-point rounding errors.
-- ============================================================================

CREATE TABLE IF NOT EXISTS ledger_accounts (
    id            TEXT PRIMARY KEY,
    user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name          TEXT NOT NULL,
    account_type  TEXT NOT NULL DEFAULT 'cash', -- cash | wechat | alipay | bank | credit
    balance_cents INTEGER NOT NULL DEFAULT 0,
    icon          TEXT,
    color         TEXT,
    created_at    TEXT NOT NULL,
    updated_at    TEXT NOT NULL,
    deleted_at    TEXT,
    dirty         INTEGER NOT NULL DEFAULT 1,
    version       INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_ledger_accounts_user ON ledger_accounts(user_id, deleted_at);

CREATE TABLE IF NOT EXISTS ledger_categories (
    id         TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name       TEXT NOT NULL,
    tx_type    TEXT NOT NULL, -- expense | income
    icon       TEXT,
    color      TEXT,
    is_default INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    deleted_at TEXT,
    dirty      INTEGER NOT NULL DEFAULT 1,
    version    INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_ledger_categories_user ON ledger_categories(user_id, tx_type, deleted_at);

CREATE TABLE IF NOT EXISTS ledger_transactions (
    id           TEXT PRIMARY KEY,
    user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    account_id   TEXT NOT NULL REFERENCES ledger_accounts(id) ON DELETE RESTRICT,
    category_id  TEXT REFERENCES ledger_categories(id) ON DELETE SET NULL,
    tx_type      TEXT NOT NULL, -- expense | income
    amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
    merchant     TEXT,
    note         TEXT,
    occurred_at  TEXT NOT NULL, -- ISO-8601 UTC timestamp of when the spending occurred
    created_at   TEXT NOT NULL,
    updated_at   TEXT NOT NULL,
    deleted_at   TEXT,
    dirty        INTEGER NOT NULL DEFAULT 1,
    version      INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_ledger_tx_user_time ON ledger_transactions(user_id, deleted_at, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_ledger_tx_category ON ledger_transactions(user_id, category_id, occurred_at DESC);

CREATE TABLE IF NOT EXISTS ledger_budgets (
    id          TEXT PRIMARY KEY,
    user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    category_id TEXT REFERENCES ledger_categories(id) ON DELETE CASCADE, -- NULL means overall monthly budget
    month       TEXT NOT NULL, -- YYYY-MM
    limit_cents INTEGER NOT NULL CHECK (limit_cents > 0),
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  TEXT,
    dirty       INTEGER NOT NULL DEFAULT 1,
    version     INTEGER NOT NULL DEFAULT 1
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_ledger_budget_scope
    ON ledger_budgets(user_id, COALESCE(category_id, ''), month)
    WHERE deleted_at IS NULL;

-- ============================================================================
-- AI Memory & Session Tables (v3)
-- ============================================================================

CREATE TABLE IF NOT EXISTS ai_messages (
    id         TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role       TEXT NOT NULL, -- user | assistant
    content    TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ai_messages_user ON ai_messages(user_id, created_at ASC);

CREATE TABLE IF NOT EXISTS ai_memories (
    id          TEXT PRIMARY KEY,
    user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    memory_type TEXT NOT NULL DEFAULT 'habit', -- habit | budget | life
    content     TEXT NOT NULL,
    created_at  TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ai_memories_user ON ai_memories(user_id, created_at DESC);
