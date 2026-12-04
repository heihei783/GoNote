import type { MediaStore } from '../../data/media';
import type { FolderRecord, FolderRow, NoteImageRow, NoteRecord, TagRow, UserRow } from '../../data/vault';
import type { Folder, FolderSummary, Note, NoteImage, Tag, User } from '../../types';

/**
 * Row -> DTO translation.
 *
 * These produce exactly the shapes the Go API returned, so every existing
 * component keeps working: snake_case fields, `undefined` instead of `null`
 * for optional strings, and timestamps as ISO strings.
 */

export function toFolder(record: FolderRecord): Folder {
  return {
    id: record.id,
    name: record.name,
    description: record.description ?? undefined,
    icon: record.icon ?? undefined,
    color: record.color ?? undefined,
    note_count: Number(record.note_count ?? 0),
    created_at: record.created_at,
    updated_at: record.updated_at,
  };
}

export function toFolderSummary(record: FolderRow): FolderSummary {
  return {
    id: record.id,
    name: record.name,
    description: record.description ?? undefined,
    icon: record.icon ?? undefined,
    color: record.color ?? undefined,
  };
}

export function toTag(row: TagRow): Tag {
  return {
    id: row.id,
    name: row.name,
    color: row.color ?? undefined,
    created_at: row.created_at,
  };
}

export async function toImage(row: NoteImageRow, media: MediaStore): Promise<NoteImage> {
  const url = await media.resolve(row.storage_key);
  return { id: row.id, image_url: url, created_at: row.created_at };
}

export async function toNote(record: NoteRecord, media: MediaStore): Promise<Note> {
  const [images] = await Promise.all([
    Promise.all(record.images.map((image) => toImage(image, media))),
  ]);

  return {
    id: record.id,
    title: record.title,
    content: record.content ?? undefined,
    is_pinned: Boolean(record.is_pinned),
    folder_id: record.folder_id ?? undefined,
    folder: record.folder ? toFolderSummary(record.folder) : undefined,
    tags: record.tags.map(toTag),
    images,
    created_at: record.created_at,
    updated_at: record.updated_at,
  };
}

export async function toUser(row: UserRow, media: MediaStore): Promise<User> {
  const avatar = row.avatar_url ? await media.resolve(row.avatar_url) : '';
  return {
    id: row.id,
    email: row.email,
    first_name: row.first_name ?? undefined,
    last_name: row.last_name ?? undefined,
    bio: row.bio ?? undefined,
    avatar_url: avatar || undefined,
  };
}
