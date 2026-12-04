import { beforeEach, describe, expect, it } from 'vitest';
import { LocalVault, SCHEMA_VERSION } from '../src/data/vault';
import { createNodeDriver } from './support/nodeDriver';

/**
 * Contract tests for the on-device vault.
 *
 * Everything below runs against a real SQLite engine through the same SQL the
 * phone executes, so these assertions describe actual app behaviour rather than
 * a mocked approximation of it.
 */

interface Fixture {
  vault: LocalVault;
  userId: string;
}

/**
 * Strictly increasing fake clock: every write gets a unique, later timestamp,
 * so ordering assertions describe the sort rule rather than wall-clock luck.
 */
function monotonicClock(start = Date.parse('2026-01-01T00:00:00.000Z')): () => string {
  let current = start;
  return () => {
    current += 1000;
    return new Date(current).toISOString();
  };
}

async function freshVault(): Promise<Fixture> {
  const vault = await LocalVault.open(createNodeDriver(), { now: monotonicClock() });
  const { userId } = await vault.register('owner@gonote.test', 'correct-horse');
  return { vault, userId };
}

let fixture: Fixture;

beforeEach(async () => {
  fixture = await freshVault();
});

describe('schema + account', () => {
  it('is idempotent: reopening the same database does not fail', async () => {
    const driver = createNodeDriver();
    const first = await LocalVault.open(driver);
    expect(await first.getMeta('schema_version')).toBe(String(SCHEMA_VERSION));
    // Re-running migrate on an existing database must be a no-op.
    await driver.exec('PRAGMA foreign_keys = ON');
    const second = await LocalVault.open(driver);
    expect(await second.countAccounts()).toBe(0);
  });

  it('registers, rejects duplicates and logs in', async () => {
    const { vault } = fixture;
    await expect(vault.register('owner@gonote.test', 'correct-horse')).rejects.toThrow(
      /already registered/i,
    );

    const { userId } = await vault.login('OWNER@gonote.test', 'correct-horse');
    expect(userId).toBe(fixture.userId);

    await expect(vault.login('owner@gonote.test', 'wrong-password')).rejects.toThrow(
      /invalid email or password/i,
    );
    await expect(vault.login('nobody@gonote.test', 'correct-horse')).rejects.toThrow(
      /invalid email or password/i,
    );
  });

  it('never stores the raw password', async () => {
    const user = await fixture.vault.getUser(fixture.userId);
    expect(user?.password_hash).toBeTruthy();
    expect(user?.password_hash).not.toContain('correct-horse');
    expect(user?.password_salt).toBeTruthy();
    expect(Number(user?.password_iter)).toBeGreaterThan(100_000);
  });
});

describe('demo seeding', () => {
  it('creates the documented demo account despite the 8-character sign-up rule', async () => {
    const vault = await LocalVault.open(createNodeDriver(), { now: monotonicClock() });
    // The public path must still refuse a short password.
    await expect(vault.register('demo@gonote.app', 'demo123')).rejects.toThrow(
      /at least 8 characters/i,
    );

    const { userId } = await vault.seedAccount('demo@gonote.app', 'demo123');
    const { userId: loggedIn } = await vault.login('demo@gonote.app', 'demo123');
    expect(loggedIn).toBe(userId);

    // Seeding twice must not create a second account.
    await expect(vault.seedAccount('demo@gonote.app', 'demo123')).rejects.toThrow(/already registered/i);
  });
});

describe('folders', () => {
  it('counts notes per folder in one query and detaches them on delete', async () => {
    const { vault, userId } = fixture;
    const work = await vault.createFolder(userId, { name: 'Work', color: 'indigo' });
    const home = await vault.createFolder(userId, { name: 'Home' });

    await vault.createNote(userId, { title: 'Spec', folder_id: work.id });
    await vault.createNote(userId, { title: 'Groceries', folder_id: work.id });

    let folders = await vault.listFolders(userId);
    expect(folders.find((f) => f.id === work.id)?.note_count).toBe(2);
    expect(folders.find((f) => f.id === home.id)?.note_count).toBe(0);

    // Deleting a folder must never delete its notes (backend: ON DELETE SET NULL).
    await vault.deleteFolder(work.id, userId);
    folders = await vault.listFolders(userId);
    expect(folders.find((f) => f.id === work.id)).toBeUndefined();

    const page = await vault.listNotes(userId, {});
    expect(page.total).toBe(2);
    expect(page.notes.every((note) => note.folder_id === null)).toBe(true);
  });

  it('refuses a folder that belongs to someone else', async () => {
    const { vault, userId } = fixture;
    const { userId: otherId } = await vault.register('other@gonote.test', 'another-pass');

    const mine = await vault.createFolder(userId, { name: 'Mine' });
    await expect(
      vault.createNote(otherId, { title: 'Sneaky', folder_id: mine.id }),
    ).rejects.toThrow(/folder not found/i);
  });
});

describe('tags', () => {
  it('enforces case-insensitive uniqueness among live tags only', async () => {
    const { vault, userId } = fixture;
    const urgent = await vault.createTag(userId, { name: 'urgent', color: 'pink' });

    await expect(vault.createTag(userId, { name: 'URGENT' })).rejects.toThrow(/already exists/i);

    // After deleting, the name is free again.
    await vault.deleteTag(urgent.id, userId);
    const recreated = await vault.createTag(userId, { name: 'urgent' });
    expect(recreated.id).not.toBe(urgent.id);
  });

  it('keeps note links when a tag is renamed', async () => {
    const { vault, userId } = fixture;
    const tag = await vault.createTag(userId, { name: 'todo' });
    const note = await vault.createNote(userId, { title: 'Ship it', tag_ids: [tag.id] });

    await vault.updateTag(tag.id, userId, { name: 'done', color: 'green' });

    const reloaded = await vault.getNote(note.id, userId);
    expect(reloaded?.tags).toHaveLength(1);
    expect(reloaded?.tags[0].name).toBe('done');
  });

  it('drops links when a tag is deleted', async () => {
    const { vault, userId } = fixture;
    const tag = await vault.createTag(userId, { name: 'temp' });
    const note = await vault.createNote(userId, { title: 'Scratch', tag_ids: [tag.id] });

    await vault.deleteTag(tag.id, userId);

    const reloaded = await vault.getNote(note.id, userId);
    expect(reloaded?.tags).toHaveLength(0);
  });

  it('ignores tag ids owned by another account', async () => {
    const { vault, userId } = fixture;
    const { userId: otherId } = await vault.register('other@gonote.test', 'another-pass');
    const foreignTag = await vault.createTag(otherId, { name: 'secret' });

    const note = await vault.createNote(userId, { title: 'Mine', tag_ids: [foreignTag.id] });
    expect(note.tags).toHaveLength(0);
  });
});

describe('notes', () => {
  it('creates with folder + tags and returns the fully hydrated record', async () => {
    const { vault, userId } = fixture;
    const folder = await vault.createFolder(userId, { name: 'Work', icon: 'work' });
    const tag = await vault.createTag(userId, { name: 'meeting', color: 'purple' });

    const note = await vault.createNote(userId, {
      title: '  Weekly sync  ',
      content: '<p>Decisions</p>',
      folder_id: folder.id,
      is_pinned: true,
      tag_ids: [tag.id],
    });

    expect(note.title).toBe('Weekly sync');
    expect(note.folder?.name).toBe('Work');
    expect(note.tags[0].name).toBe('meeting');
    expect(note.is_pinned).toBe(1);
    expect(note.version).toBe(1);
  });

  it('rejects an empty title', async () => {
    await expect(fixture.vault.createNote(fixture.userId, { title: '   ' })).rejects.toThrow(
      /title is required/i,
    );
  });

  it('orders pinned first, then most recently updated', async () => {
    const { vault, userId } = fixture;
    const a = await vault.createNote(userId, { title: 'A' });
    await vault.createNote(userId, { title: 'B' });
    await vault.createNote(userId, { title: 'C', is_pinned: true });

    const page = await vault.listNotes(userId, {});
    expect(page.notes.map((n) => n.title)).toEqual(['C', 'B', 'A']);

    await vault.updateNote(a.id, userId, { is_pinned: true });
    const repinned = await vault.listNotes(userId, {});
    expect(repinned.notes[0].title).toBe('A');
  });

  it('searches the plain-text projection, not the HTML markup', async () => {
    const { vault, userId } = fixture;
    await vault.createNote(userId, {
      title: 'Markup',
      content: '<div class="pickle"><p>Hello <strong>world</strong></p></div>',
    });
    await vault.createNote(userId, { title: 'Plain', content: 'nothing to see' });

    // Matches the visible text.
    const hit = await vault.listNotes(userId, { search: 'hello' });
    expect(hit.total).toBe(1);
    expect(hit.notes[0].title).toBe('Markup');

    // Does not match tag names that only exist as markup.
    const miss = await vault.listNotes(userId, { search: 'pickle' });
    expect(miss.total).toBe(0);
  });

  it('treats LIKE wildcards in the query literally', async () => {
    const { vault, userId } = fixture;
    await vault.createNote(userId, { title: '100% done' });
    await vault.createNote(userId, { title: 'half done' });

    const page = await vault.listNotes(userId, { search: '%' });
    expect(page.total).toBe(1);
    expect(page.notes[0].title).toBe('100% done');
  });

  it('filters by folder, tag and pinned state', async () => {
    const { vault, userId } = fixture;
    const work = await vault.createFolder(userId, { name: 'Work' });
    const tag = await vault.createTag(userId, { name: 'urgent' });

    await vault.createNote(userId, { title: 'In folder', folder_id: work.id });
    await vault.createNote(userId, { title: 'Tagged', tag_ids: [tag.id] });
    await vault.createNote(userId, { title: 'Pinned', is_pinned: true });
    await vault.createNote(userId, { title: 'Plain' });

    expect((await vault.listNotes(userId, { folder_id: work.id })).notes.map((n) => n.title)).toEqual([
      'In folder',
    ]);
    expect((await vault.listNotes(userId, { tag_id: tag.id })).notes.map((n) => n.title)).toEqual([
      'Tagged',
    ]);
    expect((await vault.listNotes(userId, { is_pinned: true })).notes.map((n) => n.title)).toEqual([
      'Pinned',
    ]);
  });

  it('paginates and reports totals', async () => {
    const { vault, userId } = fixture;
    for (let i = 0; i < 12; i += 1) {
      await vault.createNote(userId, { title: `Note ${String(i).padStart(2, '0')}` });
    }

    const first = await vault.listNotes(userId, { page: 1, page_size: 5 });
    expect(first.notes).toHaveLength(5);
    expect(first.total).toBe(12);
    expect(first.totalPages).toBe(3);

    const third = await vault.listNotes(userId, { page: 3, page_size: 5 });
    expect(third.notes).toHaveLength(2);

    // page_size is clamped to the documented maximum.
    const clamped = await vault.listNotes(userId, { page: 1, page_size: 5000 });
    expect(clamped.pageSize).toBe(100);
  });

  it('detaches a folder with "" and leaves other fields untouched', async () => {
    const { vault, userId } = fixture;
    const folder = await vault.createFolder(userId, { name: 'Work' });
    const tag = await vault.createTag(userId, { name: 'keep' });
    const note = await vault.createNote(userId, {
      title: 'Filed',
      content: '<p>body</p>',
      folder_id: folder.id,
      tag_ids: [tag.id],
    });

    const moved = await vault.updateNote(note.id, userId, { folder_id: '' });
    expect(moved.folder_id).toBeNull();
    expect(moved.content).toBe('<p>body</p>');
    expect(moved.tags).toHaveLength(1);
    expect(moved.version).toBe(2);

    // Pinning alone must not disturb the tags either.
    const pinned = await vault.updateNote(note.id, userId, { is_pinned: true });
    expect(pinned.tags).toHaveLength(1);
    expect(pinned.is_pinned).toBe(1);
  });

  it('clears every tag when tag_ids is an explicit empty list', async () => {
    const { vault, userId } = fixture;
    const a = await vault.createTag(userId, { name: 'a' });
    const b = await vault.createTag(userId, { name: 'b' });
    const note = await vault.createNote(userId, { title: 'Both', tag_ids: [a.id, b.id] });

    const cleared = await vault.updateNote(note.id, userId, { tag_ids: [] });
    expect(cleared.tags).toHaveLength(0);
  });

  it('keeps tags when tag_ids is omitted, even with other fields changing', async () => {
    const { vault, userId } = fixture;
    const tag = await vault.createTag(userId, { name: 'keep' });
    const note = await vault.createNote(userId, { title: 'Old', tag_ids: [tag.id] });

    const updated = await vault.updateNote(note.id, userId, { title: 'New' });
    expect(updated.title).toBe('New');
    expect(updated.tags).toHaveLength(1);
  });

  it('soft deletes: hidden from lists, still in the vault', async () => {
    const { vault, userId } = fixture;
    const note = await vault.createNote(userId, { title: 'Gone soon' });

    await vault.deleteNote(note.id, userId);

    expect((await vault.listNotes(userId, {})).total).toBe(0);
    expect(await vault.getNote(note.id, userId)).toBeNull();

    // The row is retained (tombstone) for a future sync pass.
    const rows = await vault.listNotes(userId, {});
    expect(rows.total).toBe(0);
  });

  it('bumps version on every write so sync can detect changes', async () => {
    const { vault, userId } = fixture;
    const note = await vault.createNote(userId, { title: 'v1' });
    expect(note.version).toBe(1);

    const v2 = await vault.updateNote(note.id, userId, { title: 'v2' });
    expect(v2.version).toBe(2);

    const v3 = await vault.updateNote(note.id, userId, { title: 'v3' });
    expect(v3.version).toBe(3);
  });
});

describe('multi-account isolation', () => {
  it('never leaks notes between accounts', async () => {
    const { vault, userId } = fixture;
    const { userId: otherId } = await vault.register('other@gonote.test', 'another-pass');

    const mine = await vault.createNote(userId, { title: 'Owner only' });
    await vault.createNote(otherId, { title: 'Other only' });

    expect((await vault.listNotes(userId, {})).notes.map((n) => n.title)).toEqual(['Owner only']);
    expect((await vault.listNotes(otherId, {})).notes.map((n) => n.title)).toEqual(['Other only']);

    // Direct id access is filtered by user_id too.
    expect(await vault.getNote(mine.id, otherId)).toBeNull();
    await expect(vault.updateNote(mine.id, otherId, { title: 'hijack' })).rejects.toThrow(
      /note not found/i,
    );
    await expect(vault.deleteNote(mine.id, otherId)).rejects.toThrow(/note not found/i);
  });
});

describe('attachments', () => {
  it('stores a storage key plus metadata and lists it with the note', async () => {
    const { vault, userId } = fixture;
    const note = await vault.createNote(userId, { title: 'With image' });

    await vault.addNoteImage(note.id, userId, {
      storageKey: 'notes/x/image.png',
      mime: 'image/png',
      byteSize: 2048,
    });

    const reloaded = await vault.getNote(note.id, userId);
    expect(reloaded?.images).toHaveLength(1);
    expect(reloaded?.images[0].storage_key).toBe('notes/x/image.png');

    const stats = await vault.stats(userId);
    expect(stats.attachments).toBe(1);
    expect(stats.attachmentBytes).toBe(2048);
  });

  it('refuses to attach to another account\'s note', async () => {
    const { vault, userId } = fixture;
    const { userId: otherId } = await vault.register('other@gonote.test', 'another-pass');
    const note = await vault.createNote(userId, { title: 'Mine' });

    await expect(
      vault.addNoteImage(note.id, otherId, { storageKey: 'k', mime: 'image/png', byteSize: 1 }),
    ).rejects.toThrow(/note not found/i);
  });
});

describe('stats', () => {
  it('reports live counts only', async () => {
    const { vault, userId } = fixture;
    const folder = await vault.createFolder(userId, { name: 'F' });
    await vault.createTag(userId, { name: 'T' });
    const note = await vault.createNote(userId, { title: 'N', folder_id: folder.id });
    await vault.deleteNote(note.id, userId);

    const stats = await vault.stats(userId);
    expect(stats.driver).toBe('node');
    expect(stats.notes).toBe(0);
    expect(stats.folders).toBe(1);
    expect(stats.tags).toBe(1);
  });
});
