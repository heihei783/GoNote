import { newId, nowIso, type SqliteLike } from './sql';

export interface AIMessageRow {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  created_at: string;
}

export interface AIMemoryRow {
  id: string;
  memory_type: string;
  content: string;
  created_at: string;
}

export class LocalAIMemory {
  private readonly db: SqliteLike;

  constructor(db: SqliteLike) {
    this.db = db;
  }

  async listMessages(userId: string, limit = 30): Promise<AIMessageRow[]> {
    const rows = await this.db.all<AIMessageRow>(
      `SELECT id, role, content, created_at
         FROM ai_messages
        WHERE user_id = ?
        ORDER BY created_at DESC
        LIMIT ?`,
      [userId, limit],
    );
    return rows.reverse();
  }

  async appendMessage(userId: string, role: 'user' | 'assistant', content: string): Promise<AIMessageRow> {
    const id = newId();
    const createdAt = nowIso();
    await this.db.run(
      `INSERT INTO ai_messages (id, user_id, role, content, created_at)
       VALUES (?, ?, ?, ?, ?)`,
      [id, userId, role, content, createdAt],
    );
    return { id, role, content, created_at: createdAt };
  }

  async clearMessages(userId: string): Promise<void> {
    await this.db.run('DELETE FROM ai_messages WHERE user_id = ?', [userId]);
  }

  async listMemories(userId: string): Promise<AIMemoryRow[]> {
    return this.db.all<AIMemoryRow>(
      `SELECT id, memory_type, content, created_at
         FROM ai_memories
        WHERE user_id = ?
        ORDER BY created_at DESC`,
      [userId],
    );
  }

  async addMemory(userId: string, content: string, memoryType = 'habit'): Promise<AIMemoryRow> {
    const trimmed = content.trim();
    if (!trimmed) throw new Error('Memory content cannot be empty');
    const id = newId();
    const createdAt = nowIso();
    await this.db.run(
      `INSERT INTO ai_memories (id, user_id, memory_type, content, created_at)
       VALUES (?, ?, ?, ?, ?)`,
      [id, userId, memoryType, trimmed, createdAt],
    );
    return { id, memory_type: memoryType, content: trimmed, created_at: createdAt };
  }

  async deleteMemory(userId: string, id: string): Promise<void> {
    await this.db.run('DELETE FROM ai_memories WHERE id = ? AND user_id = ?', [id, userId]);
  }
}
