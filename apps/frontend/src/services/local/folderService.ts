import type { CreateFolderRequest, Folder } from '../../types';
import { connect } from './context';
import { toFolder } from './mappers';

export const folderService = {
  async getAll(): Promise<Folder[]> {
    const { vault, userId } = await connect();
    const folders = await vault.listFolders(userId);
    return folders.map(toFolder);
  },

  async getById(id: string): Promise<Folder> {
    const { vault, userId } = await connect();
    const folder = await vault.getFolder(id, userId);
    if (!folder) throw new Error('Folder not found');
    return toFolder(folder);
  },

  async create(data: CreateFolderRequest): Promise<Folder> {
    const { vault, userId } = await connect();
    const folder = await vault.createFolder(userId, data);
    return toFolder(folder);
  },

  async update(id: string, data: Partial<CreateFolderRequest>): Promise<Folder> {
    const { vault, userId } = await connect();
    const folder = await vault.updateFolder(id, userId, data);
    return toFolder(folder);
  },

  async delete(id: string): Promise<void> {
    const { vault, userId } = await connect();
    await vault.deleteFolder(id, userId);
  },
};
