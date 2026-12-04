import api from '../../lib/api';
import type {
  CreateNoteRequest,
  Note,
  NoteImage,
  NoteQueryParams,
  NotesListResponse,
  UpdateNoteRequest,
} from '../../types';

/** HTTP implementation - talks to `apps/backend` (`VITE_STORAGE_MODE=remote`). */
export const noteService = {
  async getAll(params?: NoteQueryParams): Promise<NotesListResponse> {
    const response = await api.get<NotesListResponse>('/notes', { params });
    return response.data;
  },

  async getById(id: string): Promise<Note> {
    const response = await api.get<Note>(`/notes/${id}`);
    return response.data;
  },

  async create(data: CreateNoteRequest): Promise<Note> {
    const response = await api.post<Note>('/notes', data);
    return response.data;
  },

  async update(id: string, data: UpdateNoteRequest): Promise<Note> {
    const response = await api.put<Note>(`/notes/${id}`, data);
    return response.data;
  },

  async delete(id: string): Promise<void> {
    await api.delete(`/notes/${id}`);
  },

  async uploadImage(noteId: string, file: File): Promise<NoteImage> {
    const formData = new FormData();
    formData.append('image', file);
    const response = await api.post<NoteImage>(`/notes/${noteId}/images`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },
};
