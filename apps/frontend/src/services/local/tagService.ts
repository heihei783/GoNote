import type { CreateTagRequest, Tag } from '../../types';
import { connect } from './context';
import { toTag } from './mappers';

export const tagService = {
  async getAll(): Promise<Tag[]> {
    const { vault, userId } = await connect();
    const tags = await vault.listTags(userId);
    return tags.map(toTag);
  },

  async create(data: CreateTagRequest): Promise<Tag> {
    const { vault, userId } = await connect();
    const tag = await vault.createTag(userId, data);
    return toTag(tag);
  },

  /**
   * Rename or recolor in place.
   *
   * The desktop build had to fake this with delete + create because
   * `PUT /tags/:id` does not exist in the Go API - which also dropped the tag
   * from every note. Locally the association survives the rename.
   */
  async update(id: string, data: Partial<CreateTagRequest>): Promise<Tag> {
    const { vault, userId } = await connect();
    const tag = await vault.updateTag(id, userId, data);
    return toTag(tag);
  },

  async delete(id: string): Promise<void> {
    const { vault, userId } = await connect();
    await vault.deleteTag(id, userId);
  },
};
