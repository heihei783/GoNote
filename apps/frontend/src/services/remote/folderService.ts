import api from '../../lib/api';
import type { CreateFolderRequest, Folder } from '../../types';

/** HTTP implementation - talks to `apps/backend` (`VITE_STORAGE_MODE=remote`). */
export const folderService = {
  async getAll(): Promise<Folder[]> {
    const response = await api.get<Folder[]>('/folders');
    return response.data;
  },

  async getById(id: string): Promise<Folder> {
    const response = await api.get<Folder>(`/folders/${id}`);
    return response.data;
  },

  async create(data: CreateFolderRequest): Promise<Folder> {
    const response = await api.post<Folder>('/folders', data);
    return response.data;
  },

  async update(id: string, data: Partial<CreateFolderRequest>): Promise<Folder> {
    const response = await api.put<Folder>(`/folders/${id}`, data);
    return response.data;
  },

  async delete(id: string): Promise<void> {
    await api.delete(`/folders/${id}`);
  },
};
