import api from '../../lib/api';
import type { CreateTagRequest, Tag } from '../../types';

/** HTTP implementation - talks to `apps/backend` (`VITE_STORAGE_MODE=remote`). */
export const tagService = {
  async getAll(): Promise<Tag[]> {
    const response = await api.get<Tag[]>('/tags');
    return response.data;
  },

  async create(data: CreateTagRequest): Promise<Tag> {
    const response = await api.post<Tag>('/tags', data);
    return response.data;
  },

  /**
   * The API has no `PUT /tags/:id` (see cmd/api/main.go), so a rename is
   * emulated with delete + create. Note that this detaches the tag from every
   * note - one more reason the local mode exists.
   */
  async update(id: string, data: Partial<CreateTagRequest>): Promise<Tag> {
    await this.delete(id);
    return this.create({
      name: data.name ?? '',
      color: data.color,
    });
  },

  async delete(id: string): Promise<void> {
    await api.delete(`/tags/${id}`);
  },
};
