import { guessMime, mediaKey } from '../../data/media';
import type { NoteImage, NoteQueryParams, NotesListResponse, CreateNoteRequest, Note, UpdateNoteRequest } from '../../types';
import { connect } from './context';
import { toImage, toNote } from './mappers';

/** Matches the limit the desktop upload widget advertises. */
const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

export const noteService = {
  async getAll(params: NoteQueryParams = {}): Promise<NotesListResponse> {
    const { vault, media, userId } = await connect();
    const page = await vault.listNotes(userId, params);
    const notes = await Promise.all(page.notes.map((record) => toNote(record, media)));
    return {
      notes,
      total: page.total,
      page: page.page,
      page_size: page.pageSize,
      total_pages: page.totalPages,
    };
  },

  async getById(id: string): Promise<Note> {
    const { vault, media, userId } = await connect();
    const record = await vault.getNote(id, userId);
    if (!record) throw new Error('Note not found');
    return toNote(record, media);
  },

  async create(data: CreateNoteRequest): Promise<Note> {
    const { vault, media, userId } = await connect();
    const record = await vault.createNote(userId, {
      title: data.title,
      content: data.content ?? null,
      // '' and undefined both mean "no folder" on create, matching the backend.
      folder_id: data.folder_id ?? null,
      is_pinned: data.is_pinned ?? false,
      tag_ids: data.tag_ids,
    });
    return toNote(record, media);
  },

  async update(id: string, data: UpdateNoteRequest): Promise<Note> {
    const { vault, media, userId } = await connect();
    const record = await vault.updateNote(id, userId, {
      title: data.title,
      content: data.content,
      // The UI clears a folder by sending '', so an empty string must mean
      // "detach" while an omitted field means "leave alone".
      folder_id: data.folder_id,
      is_pinned: data.is_pinned,
      tag_ids: data.tag_ids,
    });
    return toNote(record, media);
  },

  async delete(id: string): Promise<void> {
    const { vault, userId } = await connect();
    await vault.deleteNote(id, userId);
  },

  /** Store the file on disk and link it to the note; returns a loadable URL. */
  async uploadImage(noteId: string, file: File): Promise<NoteImage> {
    if (file.size > MAX_ATTACHMENT_BYTES) {
      throw new Error('Image is larger than 10MB');
    }
    const { vault, media, userId } = await connect();
    const mime = guessMime(file);
    const key = mediaKey(`notes/${noteId}`, mime, file.name);
    const meta = await media.putFile(key, file);
    const row = await vault.addNoteImage(noteId, userId, {
      storageKey: key,
      mime: meta.mime,
      byteSize: meta.byteSize,
    });
    return toImage(row, media);
  },
};
