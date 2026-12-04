import { LocalAIMemory, type AIMemoryRow, type AIMessageRow } from '../../data/aiMemory';
import { connect } from './context';

async function getMemoryStore(): Promise<{ store: LocalAIMemory; userId: string }> {
  const { vault, userId } = await connect();
  return { store: new LocalAIMemory(vault.rawDb), userId };
}

export const localAIMemoryService = {
  async listMessages(limit = 30): Promise<AIMessageRow[]> {
    const { store, userId } = await getMemoryStore();
    return store.listMessages(userId, limit);
  },

  async appendMessage(role: 'user' | 'assistant', content: string): Promise<AIMessageRow> {
    const { store, userId } = await getMemoryStore();
    return store.appendMessage(userId, role, content);
  },

  async clearMessages(): Promise<void> {
    const { store, userId } = await getMemoryStore();
    return store.clearMessages(userId);
  },

  async listMemories(): Promise<AIMemoryRow[]> {
    const { store, userId } = await getMemoryStore();
    return store.listMemories(userId);
  },

  async addMemory(content: string, memoryType = 'habit'): Promise<AIMemoryRow> {
    const { store, userId } = await getMemoryStore();
    return store.addMemory(userId, content, memoryType);
  },

  async deleteMemory(id: string): Promise<void> {
    const { store, userId } = await getMemoryStore();
    return store.deleteMemory(userId, id);
  },
};
