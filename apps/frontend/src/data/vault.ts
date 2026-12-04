import schemaSql from './schema.sql?raw';
import { hashPassword, isValidEmail, randomToken, verifyPassword } from './crypto';
import { escapeLike, newId, nowIso, stripHtml, type SqliteLike, type SqlValue } from './sql';

/**
 * LocalVault - every read and write the app performs on-device.
 *
 * This is the mobile equivalent of the backend's repository + service layers,
 * collapsed into one class because there is no network boundary to cross: the
 * rules that used to be split (ownership checks in SQL, tag/folder validation in
 * services, DTO shaping in `mapNoteToDTO`) all live here, and the HTTP-facing
 * services in `src/services/local/*` only translate rows into the DTOs the React
 * components already expect.
 *
 * Ownership is enforced in SQL (`WHERE user_id = ?` on every statement), exactly
 * like the backend, so a stale UI cannot read another account's row.
 */

export const SCHEMA_VERSION = 3;

export interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  password_salt: string | null;
  password_iter: number | null;
  first_name: string | null;
  last_name: string | null;
  bio: string | null;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface FolderRow {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  icon: string | null;
  color: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface TagRow {
  id: string;
  user_id: string;
  name: string;
  color: string | null;
  created_at: string;
  deleted_at: string | null;
}

export interface NoteImageRow {
  id: string;
  note_id: string;
  storage_key: string;
  mime: string | null;
  byte_size: number | null;
  created_at: string;
}

export interface NoteRow {
  id: string;
  user_id: string;
  folder_id: string | null;
  title: string;
  content: string | null;
  content_text: string | null;
  is_pinned: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface FolderRecord extends FolderRow {
  note_count: number;
}

export interface NoteRecord extends NoteRow {
  folder: FolderRow | null;
  tags: TagRow[];
  images: NoteImageRow[];
}

export interface NoteQuery {
  page?: number;
  page_size?: number;
  search?: string;
  folder_id?: string;
  tag_id?: string;
  is_pinned?: boolean;
}

export interface NoteListPage {
  notes: NoteRecord[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface CreateNoteInput {
  title: string;
  content?: string | null;
  folder_id?: string | null;
  is_pinned?: boolean;
  tag_ids?: string[];
}

export interface UpdateNotePatch {
  title?: string;
  content?: string | null;
  folder_id?: string | null;
  is_pinned?: boolean;
  tag_ids?: string[];
}

export interface CreateFolderInput {
  name: string;
  description?: string | null;
  icon?: string | null;
  color?: string | null;
}

export interface UpdateFolderPatch {
  name?: string;
  description?: string | null;
  icon?: string | null;
  color?: string | null;
}

export interface CreateTagInput {
  name: string;
  color?: string | null;
}

export interface UpdateTagPatch {
  name?: string;
  color?: string | null;
}

export interface VaultStats {
  driver: SqliteLike['kind'];
  notes: number;
  folders: number;
  tags: number;
  attachments: number;
  attachmentBytes: number;
}

const MAX_PAGE_SIZE = 100;
const DEFAULT_PAGE_SIZE = 10;

export interface LocalVaultOptions {
  /**
   * Injectable clock.
   *
   * Timestamps have millisecond precision, so two writes in the same tick would
   * otherwise produce an unstable sort (and unstable pagination). Tests pass a
   * monotonic fake clock; the app uses the real one.
   */
  now?: () => string;
}

export class LocalVault {
  private readonly db: SqliteLike;
  private readonly now: () => string;

  private constructor(db: SqliteLike, options: LocalVaultOptions = {}) {
    this.db = db;
    this.now = options.now ?? nowIso;
  }

  static async open(db: SqliteLike, options: LocalVaultOptions = {}): Promise<LocalVault> {
    const vault = new LocalVault(db, options);
    await vault.migrate();
    return vault;
  }

  get driver(): SqliteLike['kind'] {
    return this.db.kind;
  }

  get rawDb(): SqliteLike {
    return this.db;
  }

  async close(): Promise<void> {
    await this.db.close();
  }

  // ---------------------------------------------------------------- schema ---

  private async migrate(): Promise<void> {
    await this.db.exec('PRAGMA foreign_keys = ON');
    await this.db.exec(schemaSql);

    const version = Number((await this.getMeta('schema_version')) ?? 0);
    if (version === 0) {
      await this.setMeta('schema_version', String(SCHEMA_VERSION));
      return;
    }
    if (version > SCHEMA_VERSION) {
      throw new Error(
        `[gonote] vault schema v${version} is newer than this build (v${SCHEMA_VERSION}). Update the app.`,
      );
    }
    if (version < SCHEMA_VERSION) {
      await this.setMeta('schema_version', String(SCHEMA_VERSION));
    }
  }

  private async tx<T>(work: () => Promise<T>): Promise<T> {
    await this.db.run('BEGIN');
    try {
      const result = await work();
      await this.db.run('COMMIT');
      return result;
    } catch (error) {
      try {
        await this.db.run('ROLLBACK');
      } catch {
        // Rollback can fail if the statement already aborted the transaction.
      }
      throw error;
    }
  }

  // ------------------------------------------------------------------ meta ---

  async getMeta(key: string): Promise<string | null> {
    const rows = await this.db.all<{ value: string }>('SELECT value FROM meta WHERE key = ?', [key]);
    return rows.length ? rows[0].value : null;
  }

  async setMeta(key: string, value: string): Promise<void> {
    await this.db.run(
      'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      [key, value],
    );
  }

  // --------------------------------------------------------------- account ---

  async countAccounts(): Promise<number> {
    const rows = await this.db.all<{ total: number }>('SELECT COUNT(*) AS total FROM users');
    return Number(rows[0]?.total ?? 0);
  }

  async findUserByEmail(email: string): Promise<UserRow | null> {
    const rows = await this.db.all<UserRow>('SELECT * FROM users WHERE email = ?', [normaliseEmail(email)]);
    return rows[0] ?? null;
  }

  async getUser(userId: string): Promise<UserRow | null> {
    const rows = await this.db.all<UserRow>('SELECT * FROM users WHERE id = ?', [userId]);
    return rows[0] ?? null;
  }

  async register(email: string, password: string): Promise<{ userId: string; token: string }> {
    const normalised = normaliseEmail(email);
    if (!isValidEmail(normalised)) throw new Error('Enter a valid email address');
    if (password.length < 8) throw new Error('Password must be at least 8 characters');

    const existing = await this.findUserByEmail(normalised);
    if (existing) throw new Error('Email already registered');

    const { userId } = await this.insertAccount(normalised, password);
    return { userId, token: randomToken() };
  }

  /**
   * Create an account without the interactive password policy.
   *
   * The demo seeder needs this for the same reason `cmd/seed` in the Go backend
   * hashes `demo123` directly: a seeded fixture is not a user sign-up, and the
   * documented demo password is 7 characters long.
   */
  async seedAccount(email: string, password: string): Promise<{ userId: string }> {
    const normalised = normaliseEmail(email);
    if (!isValidEmail(normalised)) throw new Error('Enter a valid email address');
    const existing = await this.findUserByEmail(normalised);
    if (existing) throw new Error('Email already registered');
    return this.insertAccount(normalised, password);
  }

  private async insertAccount(email: string, password: string): Promise<{ userId: string }> {
    const { hash, salt, iter } = await hashPassword(password);
    const id = newId();
    const ts = this.now();

    await this.db.run(
      `INSERT INTO users (id, email, password_hash, password_salt, password_iter, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, email, hash, salt, iter, ts, ts],
    );

    await this.setMeta('last_user_id', id);
    return { userId: id };
  }

  async login(email: string, password: string): Promise<{ userId: string; token: string }> {
    const user = await this.findUserByEmail(email);
    // Same message for "no such account" and "wrong password": no account
    // enumeration, mirroring auth_service.go.
    const invalid = new Error('Invalid email or password');
    if (!user || !user.password_hash || !user.password_salt || !user.password_iter) throw invalid;

    const ok = await verifyPassword(password, {
      hash: user.password_hash,
      salt: user.password_salt,
      iter: Number(user.password_iter),
    });
    if (!ok) throw invalid;

    await this.setMeta('last_user_id', user.id);
    return { userId: user.id, token: randomToken() };
  }

  async updateUser(
    userId: string,
    patch: { first_name?: string | null; last_name?: string | null; bio?: string | null },
  ): Promise<UserRow> {
    const current = await this.getUser(userId);
    if (!current) throw new Error('User not found');

    const sets: string[] = [];
    const params: SqlValue[] = [];
    if (patch.first_name !== undefined) {
      sets.push('first_name = ?');
      params.push(patch.first_name);
    }
    if (patch.last_name !== undefined) {
      sets.push('last_name = ?');
      params.push(patch.last_name);
    }
    if (patch.bio !== undefined) {
      sets.push('bio = ?');
      params.push(patch.bio);
    }
    if (sets.length === 0) return current;

    sets.push('updated_at = ?');
    params.push(this.now(), userId);
    await this.db.run(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`, params);

    const updated = await this.getUser(userId);
    if (!updated) throw new Error('User not found');
    return updated;
  }

  async setAvatar(userId: string, storageKey: string): Promise<UserRow> {
    await this.db.run('UPDATE users SET avatar_url = ?, updated_at = ? WHERE id = ?', [
      storageKey,
      this.now(),
      userId,
    ]);
    const updated = await this.getUser(userId);
    if (!updated) throw new Error('User not found');
    return updated;
  }

  // --------------------------------------------------------------- folders ---

  async listFolders(userId: string): Promise<FolderRecord[]> {
    return this.db.all<FolderRecord>(
      `SELECT f.*, COUNT(n.id) AS note_count
         FROM folders f
         LEFT JOIN notes n
                ON n.folder_id = f.id
               AND n.user_id = f.user_id
               AND n.deleted_at IS NULL
        WHERE f.user_id = ?
          AND f.deleted_at IS NULL
        GROUP BY f.id
        ORDER BY f.created_at DESC`,
      [userId],
    );
  }

  async getFolder(id: string, userId: string): Promise<FolderRecord | null> {
    const rows = await this.db.all<FolderRecord>(
      `SELECT f.*,
              (SELECT COUNT(*) FROM notes n
                WHERE n.folder_id = f.id AND n.user_id = f.user_id AND n.deleted_at IS NULL) AS note_count
         FROM folders f
        WHERE f.id = ? AND f.user_id = ? AND f.deleted_at IS NULL`,
      [id, userId],
    );
    return rows[0] ?? null;
  }

  async createFolder(userId: string, input: CreateFolderInput): Promise<FolderRecord> {
    const name = input.name.trim();
    if (!name) throw new Error('Folder name is required');

    const id = newId();
    const ts = this.now();
    await this.db.run(
      `INSERT INTO folders (id, user_id, name, description, icon, color, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, userId, name, input.description ?? null, input.icon ?? null, input.color ?? null, ts, ts],
    );

    const created = await this.getFolder(id, userId);
    if (!created) throw new Error('Failed to create folder');
    return created;
  }

  async updateFolder(id: string, userId: string, patch: UpdateFolderPatch): Promise<FolderRecord> {
    const current = await this.getFolder(id, userId);
    if (!current) throw new Error('Folder not found');

    const sets: string[] = [];
    const params: SqlValue[] = [];
    if (patch.name !== undefined) {
      const name = patch.name.trim();
      if (!name) throw new Error('Folder name is required');
      sets.push('name = ?');
      params.push(name);
    }
    if (patch.description !== undefined) {
      sets.push('description = ?');
      params.push(patch.description);
    }
    if (patch.icon !== undefined) {
      sets.push('icon = ?');
      params.push(patch.icon);
    }
    if (patch.color !== undefined) {
      sets.push('color = ?');
      params.push(patch.color);
    }
    if (sets.length === 0) return current;

    sets.push('updated_at = ?', 'dirty = 1', 'version = version + 1');
    params.push(this.now(), id, userId);
    await this.db.run(`UPDATE folders SET ${sets.join(', ')} WHERE id = ? AND user_id = ?`, params);

    const updated = await this.getFolder(id, userId);
    if (!updated) throw new Error('Folder not found');
    return updated;
  }

  /**
   * Delete a folder without deleting its notes.
   *
   * The backend gets this from `ON DELETE SET NULL`; a soft delete never fires
   * that constraint, so the notes are detached explicitly in the same
   * transaction.
   */
  async deleteFolder(id: string, userId: string): Promise<void> {
    const current = await this.getFolder(id, userId);
    if (!current) throw new Error('Folder not found');

    const ts = this.now();
    await this.tx(async () => {
      await this.db.run(
        'UPDATE folders SET deleted_at = ?, dirty = 1, version = version + 1 WHERE id = ? AND user_id = ?',
        [ts, id, userId],
      );
      await this.db.run(
        `UPDATE notes
            SET folder_id = NULL, updated_at = ?, dirty = 1, version = version + 1
          WHERE folder_id = ? AND user_id = ? AND deleted_at IS NULL`,
        [ts, id, userId],
      );
    });
  }

  // ------------------------------------------------------------------ tags ---

  async listTags(userId: string): Promise<TagRow[]> {
    return this.db.all<TagRow>(
      'SELECT * FROM tags WHERE user_id = ? AND deleted_at IS NULL ORDER BY name ASC',
      [userId],
    );
  }

  async getTag(id: string, userId: string): Promise<TagRow | null> {
    const rows = await this.db.all<TagRow>(
      'SELECT * FROM tags WHERE id = ? AND user_id = ? AND deleted_at IS NULL',
      [id, userId],
    );
    return rows[0] ?? null;
  }

  async createTag(userId: string, input: CreateTagInput): Promise<TagRow> {
    const name = input.name.trim();
    if (!name) throw new Error('Tag name is required');
    if (name.length > 50) throw new Error('Tag name must be 50 characters or fewer');

    const duplicate = await this.db.all<{ id: string }>(
      'SELECT id FROM tags WHERE user_id = ? AND name = ? COLLATE NOCASE AND deleted_at IS NULL',
      [userId, name],
    );
    if (duplicate.length) throw new Error('Tag with this name already exists');

    const id = newId();
    try {
      await this.db.run('INSERT INTO tags (id, user_id, name, color, created_at) VALUES (?, ?, ?, ?, ?)', [
        id,
        userId,
        name,
        input.color ?? null,
        this.now(),
      ]);
    } catch {
      // The partial unique index is the real guard; a concurrent insert lands here.
      throw new Error('Tag with this name already exists');
    }

    const created = await this.getTag(id, userId);
    if (!created) throw new Error('Failed to create tag');
    return created;
  }

  /**
   * Rename / recolor a tag in place.
   *
   * The desktop UI used to emulate an update with delete + create because the
   * Go API has no `PUT /tags/:id`; locally that is unnecessary, and doing it the
   * old way silently detaches the tag from every note.
   */
  async updateTag(id: string, userId: string, patch: UpdateTagPatch): Promise<TagRow> {
    const current = await this.getTag(id, userId);
    if (!current) throw new Error('Tag not found');

    const sets: string[] = [];
    const params: SqlValue[] = [];
    if (patch.name !== undefined) {
      const name = patch.name.trim();
      if (!name) throw new Error('Tag name is required');
      const duplicate = await this.db.all<{ id: string }>(
        'SELECT id FROM tags WHERE user_id = ? AND name = ? COLLATE NOCASE AND deleted_at IS NULL AND id <> ?',
        [userId, name, id],
      );
      if (duplicate.length) throw new Error('Tag with this name already exists');
      sets.push('name = ?');
      params.push(name);
    }
    if (patch.color !== undefined) {
      sets.push('color = ?');
      params.push(patch.color);
    }
    if (sets.length === 0) return current;

    sets.push('dirty = 1', 'version = version + 1');
    params.push(id, userId);
    await this.db.run(`UPDATE tags SET ${sets.join(', ')} WHERE id = ? AND user_id = ?`, params);

    const updated = await this.getTag(id, userId);
    if (!updated) throw new Error('Tag not found');
    return updated;
  }

  async deleteTag(id: string, userId: string): Promise<void> {
    const current = await this.getTag(id, userId);
    if (!current) throw new Error('Tag not found');

    await this.tx(async () => {
      await this.db.run(
        'UPDATE tags SET deleted_at = ?, dirty = 1, version = version + 1 WHERE id = ? AND user_id = ?',
        [this.now(), id, userId],
      );
      await this.db.run('DELETE FROM note_tags WHERE tag_id = ?', [id]);
    });
  }

  // ----------------------------------------------------------------- notes ---

  async listNotes(userId: string, query: NoteQuery = {}): Promise<NoteListPage> {
    const page = Math.max(1, Math.trunc(query.page ?? 1) || 1);
    const pageSize = Math.min(
      MAX_PAGE_SIZE,
      Math.max(1, Math.trunc(query.page_size ?? DEFAULT_PAGE_SIZE) || DEFAULT_PAGE_SIZE),
    );

    const where: string[] = ['n.user_id = ?', 'n.deleted_at IS NULL'];
    const params: SqlValue[] = [userId];

    if (query.folder_id) {
      where.push('n.folder_id = ?');
      params.push(query.folder_id);
    }
    if (typeof query.is_pinned === 'boolean') {
      where.push('n.is_pinned = ?');
      params.push(query.is_pinned ? 1 : 0);
    }
    if (query.tag_id) {
      where.push(
        `EXISTS (SELECT 1 FROM note_tags nt
                   JOIN tags t ON t.id = nt.tag_id
                  WHERE nt.note_id = n.id AND nt.tag_id = ? AND t.deleted_at IS NULL)`,
      );
      params.push(query.tag_id);
    }
    const search = query.search?.trim();
    if (search) {
      const pattern = `%${escapeLike(search)}%`;
      where.push(
        "(LOWER(n.title) LIKE ? ESCAPE '\\' OR LOWER(COALESCE(n.content_text, '')) LIKE ? ESCAPE '\\')",
      );
      params.push(pattern, pattern);
    }

    const whereSql = where.join(' AND ');

    const countRows = await this.db.all<{ total: number }>(
      `SELECT COUNT(*) AS total FROM notes n WHERE ${whereSql}`,
      params,
    );
    const total = Number(countRows[0]?.total ?? 0);

    const rows = await this.db.all<NoteRow>(
      `SELECT n.* FROM notes n
        WHERE ${whereSql}
        ORDER BY n.is_pinned DESC, n.updated_at DESC, n.rowid DESC
        LIMIT ? OFFSET ?`,
      [...params, pageSize, (page - 1) * pageSize],
    );

    const notes = await this.hydrate(rows);
    return {
      notes,
      total,
      page,
      pageSize,
      totalPages: total === 0 ? 0 : Math.ceil(total / pageSize),
    };
  }

  async getNote(id: string, userId: string): Promise<NoteRecord | null> {
    const rows = await this.db.all<NoteRow>(
      'SELECT * FROM notes WHERE id = ? AND user_id = ? AND deleted_at IS NULL',
      [id, userId],
    );
    if (!rows.length) return null;
    const [hydrated] = await this.hydrate(rows);
    return hydrated ?? null;
  }

  async createNote(userId: string, input: CreateNoteInput): Promise<NoteRecord> {
    const title = input.title.trim();
    if (!title) throw new Error('Title is required');
    if (title.length > 255) throw new Error('Title must be 255 characters or fewer');

    const id = newId();
    const ts = this.now();
    const folderId = await this.validateFolder(input.folder_id, userId);
    const content = input.content ?? null;

    await this.tx(async () => {
      await this.db.run(
        `INSERT INTO notes
           (id, user_id, folder_id, title, content, content_text, is_pinned, created_at, updated_at, deleted_at, dirty, version)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 1, 1)`,
        [
          id,
          userId,
          folderId,
          title,
          content,
          stripHtml(content ?? ''),
          input.is_pinned ? 1 : 0,
          ts,
          ts,
        ],
      );
      await this.replaceNoteTags(id, userId, input.tag_ids);
    });

    const created = await this.getNote(id, userId);
    if (!created) throw new Error('Failed to create note');
    return created;
  }

  async updateNote(id: string, userId: string, patch: UpdateNotePatch): Promise<NoteRecord> {
    const current = await this.getNote(id, userId);
    if (!current) throw new Error('Note not found');

    const sets: string[] = [];
    const params: SqlValue[] = [];

    if (patch.title !== undefined) {
      const title = patch.title.trim();
      if (!title) throw new Error('Title is required');
      sets.push('title = ?');
      params.push(title);
    }
    if (patch.content !== undefined) {
      sets.push('content = ?', 'content_text = ?');
      params.push(patch.content, stripHtml(patch.content ?? ''));
    }
    if (patch.is_pinned !== undefined) {
      sets.push('is_pinned = ?');
      params.push(patch.is_pinned ? 1 : 0);
    }
    if (patch.folder_id !== undefined) {
      sets.push('folder_id = ?');
      params.push(await this.validateFolder(patch.folder_id, userId));
    }

    sets.push('updated_at = ?', 'dirty = 1', 'version = version + 1');
    params.push(this.now(), id, userId);

    await this.tx(async () => {
      await this.db.run(`UPDATE notes SET ${sets.join(', ')} WHERE id = ? AND user_id = ?`, params);
      if (patch.tag_ids !== undefined) {
        await this.replaceNoteTags(id, userId, patch.tag_ids);
      }
    });

    const updated = await this.getNote(id, userId);
    if (!updated) throw new Error('Note not found');
    return updated;
  }

  /** Soft delete: a later sync can still tell "deleted" apart from "never seen". */
  async deleteNote(id: string, userId: string): Promise<void> {
    const current = await this.getNote(id, userId);
    if (!current) throw new Error('Note not found');

    await this.db.run(
      `UPDATE notes
          SET deleted_at = ?, dirty = 1, version = version + 1
        WHERE id = ? AND user_id = ? AND deleted_at IS NULL`,
      [this.now(), id, userId],
    );
  }

  async addNoteImage(
    noteId: string,
    userId: string,
    input: { storageKey: string; mime: string; byteSize: number },
  ): Promise<NoteImageRow> {
    const note = await this.getNote(noteId, userId);
    if (!note) throw new Error('Note not found');

    const id = newId();
    const ts = this.now();
    await this.db.run(
      `INSERT INTO note_images (id, note_id, storage_key, mime, byte_size, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [id, noteId, input.storageKey, input.mime, input.byteSize, ts],
    );

    return {
      id,
      note_id: noteId,
      storage_key: input.storageKey,
      mime: input.mime,
      byte_size: input.byteSize,
      created_at: ts,
    };
  }

  async listNoteImages(noteId: string, userId: string): Promise<NoteImageRow[]> {
    const note = await this.getNote(noteId, userId);
    if (!note) throw new Error('Note not found');
    return this.db.all<NoteImageRow>(
      'SELECT * FROM note_images WHERE note_id = ? ORDER BY created_at ASC',
      [noteId],
    );
  }

  // -------------------------------------------------------------- internals ---

  /**
   * `undefined` means "leave the folder alone"; `null` or `''` detaches; any
   * other value must be a live folder owned by this user (the backend silently
   * drops unknown folders, which hides typos - we fail loudly instead).
   */
  private async validateFolder(
    folderId: string | null | undefined,
    userId: string,
  ): Promise<string | null> {
    if (folderId === undefined || folderId === null || folderId === '') return null;
    const folder = await this.getFolder(folderId, userId);
    if (!folder) throw new Error('Folder not found');
    return folder.id;
  }

  private async replaceNoteTags(
    noteId: string,
    userId: string,
    tagIds: string[] | undefined,
  ): Promise<void> {
    await this.db.run('DELETE FROM note_tags WHERE note_id = ?', [noteId]);
    if (!tagIds || tagIds.length === 0) return;

    const unique = [...new Set(tagIds)].filter(Boolean);
    if (unique.length === 0) return;

    const placeholders = unique.map(() => '?').join(', ');
    const owned = await this.db.all<{ id: string }>(
      `SELECT id FROM tags
        WHERE user_id = ? AND deleted_at IS NULL AND id IN (${placeholders})`,
      [userId, ...unique],
    );
    for (const tag of owned) {
      await this.db.run('INSERT OR IGNORE INTO note_tags (note_id, tag_id) VALUES (?, ?)', [
        noteId,
        tag.id,
      ]);
    }
  }

  /**
   * Load tags / images / folder for a page of notes with three queries total.
   *
   * The Go backend loads the same associations with GORM `Preload` (also fine),
   * but folder note counts there are computed one row at a time - see
   * `mapFolderToDTO` in folder_service.go. Here the count comes from one
   * GROUP BY.
   */
  private async hydrate(rows: NoteRow[]): Promise<NoteRecord[]> {
    if (rows.length === 0) return [];

    const ids = rows.map((row) => row.id);
    const placeholders = ids.map(() => '?').join(', ');

    const tagLinks = await this.db.all<TagRow & { note_id: string }>(
      `SELECT nt.note_id AS note_id, t.*
         FROM note_tags nt
         JOIN tags t ON t.id = nt.tag_id
        WHERE nt.note_id IN (${placeholders})
          AND t.deleted_at IS NULL
        ORDER BY t.name ASC`,
      ids,
    );

    const images = await this.db.all<NoteImageRow>(
      `SELECT * FROM note_images WHERE note_id IN (${placeholders}) ORDER BY created_at ASC`,
      ids,
    );

    const folderIds = [...new Set(rows.map((row) => row.folder_id).filter((v): v is string => !!v))];
    const folders = folderIds.length
      ? await this.db.all<FolderRow>(
          `SELECT * FROM folders WHERE id IN (${folderIds.map(() => '?').join(', ')}) AND deleted_at IS NULL`,
          folderIds,
        )
      : [];

    const tagsByNote = new Map<string, TagRow[]>();
    for (const link of tagLinks) {
      const list = tagsByNote.get(link.note_id) ?? [];
      list.push(link);
      tagsByNote.set(link.note_id, list);
    }

    const imagesByNote = new Map<string, NoteImageRow[]>();
    for (const image of images) {
      const list = imagesByNote.get(image.note_id) ?? [];
      list.push(image);
      imagesByNote.set(image.note_id, list);
    }

    const folderById = new Map(folders.map((folder) => [folder.id, folder]));

    return rows.map((row) => ({
      ...row,
      folder: row.folder_id ? folderById.get(row.folder_id) ?? null : null,
      tags: tagsByNote.get(row.id) ?? [],
      images: imagesByNote.get(row.id) ?? [],
    }));
  }

  async stats(userId: string): Promise<VaultStats> {
    const one = async (sql: string): Promise<number> => {
      const rows = await this.db.all<{ value: number }>(sql, [userId]);
      return Number(rows[0]?.value ?? 0);
    };

    const notes = await one('SELECT COUNT(*) AS value FROM notes WHERE user_id = ? AND deleted_at IS NULL');
    const folders = await one(
      'SELECT COUNT(*) AS value FROM folders WHERE user_id = ? AND deleted_at IS NULL',
    );
    const tags = await one('SELECT COUNT(*) AS value FROM tags WHERE user_id = ? AND deleted_at IS NULL');
    const attachments = await one(
      `SELECT COUNT(*) AS value FROM note_images i
         JOIN notes n ON n.id = i.note_id
        WHERE n.user_id = ? AND n.deleted_at IS NULL`,
    );
    const attachmentBytes = await one(
      `SELECT COALESCE(SUM(i.byte_size), 0) AS value FROM note_images i
         JOIN notes n ON n.id = i.note_id
        WHERE n.user_id = ? AND n.deleted_at IS NULL`,
    );

    return { driver: this.db.kind, notes, folders, tags, attachments, attachmentBytes };
  }
}

function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}
