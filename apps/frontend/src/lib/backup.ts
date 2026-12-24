import { folderService } from '../services/folderService';
import { noteService } from '../services/noteService';
import { tagService } from '../services/tagService';
import { localLedgerService } from '../services/local/ledgerService';
import type { Folder, LedgerAccount, LedgerCategory, LedgerTransaction, Note, Tag } from '../types';
import { getBudgetConfig, saveBudgetConfig, type BudgetConfig } from './budget';
import { listTemplates, saveTemplates, type LedgerTemplate } from './templates';
import { listReminders, type NoteReminder } from './reminders';

export interface GoNoteBackupPayload {
  version: 1;
  exportedAt: string;
  folders: Folder[];
  tags: Tag[];
  notes: Note[];
  accounts: LedgerAccount[];
  categories: LedgerCategory[];
  transactions: LedgerTransaction[];
  budget: BudgetConfig;
  templates: LedgerTemplate[];
  reminders: NoteReminder[];
}

export interface GoNoteBackupEnvelope {
  format: 'gonote-backup';
  version: 1;
  encrypted: boolean;
  salt?: string;
  iv?: string;
  ciphertext?: string;
  payload?: GoNoteBackupPayload;
}

export interface BackupRestoreResult {
  foldersRestored: number;
  tagsRestored: number;
  notesRestored: number;
  transactionsRestored: number;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function deriveAesKey(password: string, salt: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function sealBackupPayload(
  payload: GoNoteBackupPayload,
  password?: string,
): Promise<string> {
  const trimmedPwd = password?.trim();
  if (!trimmedPwd) {
    const envelope: GoNoteBackupEnvelope = {
      format: 'gonote-backup',
      version: 1,
      encrypted: false,
      payload,
    };
    return JSON.stringify(envelope, null, 2);
  }

  const salt = new Uint8Array(new ArrayBuffer(16));
  const iv = new Uint8Array(new ArrayBuffer(12));
  crypto.getRandomValues(salt);
  crypto.getRandomValues(iv);

  const key = await deriveAesKey(trimmedPwd, salt);
  const plainBytes = new TextEncoder().encode(JSON.stringify(payload));
  const encryptedBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plainBytes);

  const envelope: GoNoteBackupEnvelope = {
    format: 'gonote-backup',
    version: 1,
    encrypted: true,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(encryptedBuf)),
  };
  return JSON.stringify(envelope, null, 2);
}

export async function openBackupEnvelope(
  rawText: string,
  password?: string,
): Promise<GoNoteBackupPayload> {
  let envelope: GoNoteBackupEnvelope;
  try {
    envelope = JSON.parse(rawText) as GoNoteBackupEnvelope;
  } catch {
    throw new Error('备份文件格式无效（非合法 JSON）');
  }

  if (envelope.format !== 'gonote-backup' || envelope.version !== 1) {
    throw new Error('不支持的备份文件格式');
  }

  if (!envelope.encrypted) {
    if (!envelope.payload) throw new Error('备份文件缺少数据体');
    return envelope.payload;
  }

  const trimmedPwd = password?.trim();
  if (!trimmedPwd) {
    throw new Error('该备份已加密，请输入解密密码');
  }
  if (!envelope.salt || !envelope.iv || !envelope.ciphertext) {
    throw new Error('加密备份文件不完整');
  }

  try {
    const salt = base64ToBytes(envelope.salt);
    const iv = base64ToBytes(envelope.iv);
    const cipherBytes = base64ToBytes(envelope.ciphertext);
    const key = await deriveAesKey(trimmedPwd, salt);
    const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipherBytes);
    const json = new TextDecoder().decode(plainBuf);
    return JSON.parse(json) as GoNoteBackupPayload;
  } catch {
    throw new Error('解密失败，密码错误或文件已损坏');
  }
}

export async function exportFullBackup(password?: string): Promise<string> {
  const [folders, tags, notesRes, accounts, categories, transactions] = await Promise.all([
    folderService.getAll(),
    tagService.getAll(),
    noteService.getAll({ page_size: 500 }),
    localLedgerService.getAccounts(),
    localLedgerService.getCategories(),
    localLedgerService.listTransactions({ limit: 5000 }),
  ]);

  const payload: GoNoteBackupPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    folders: folders || [],
    tags: tags || [],
    notes: notesRes.notes || [],
    accounts: accounts || [],
    categories: categories || [],
    transactions: transactions || [],
    budget: getBudgetConfig(),
    templates: listTemplates(),
    reminders: listReminders(),
  };

  return sealBackupPayload(payload, password);
}

export async function restoreFullBackup(
  rawText: string,
  password?: string,
): Promise<BackupRestoreResult> {
  const payload = await openBackupEnvelope(rawText, password);

  // 1. Folders (dedupe by name)
  const existingFolders = await folderService.getAll();
  const folderIdMap = new Map<string, string>();
  const existingFolderByName = new Map(existingFolders.map((f) => [f.name, f.id]));
  let foldersRestored = 0;

  for (const folder of payload.folders || []) {
    const existingId = existingFolderByName.get(folder.name);
    if (existingId) {
      folderIdMap.set(folder.id, existingId);
    } else {
      const created = await folderService.create({
        name: folder.name,
        description: folder.description,
        icon: folder.icon,
        color: folder.color,
      });
      folderIdMap.set(folder.id, created.id);
      existingFolderByName.set(created.name, created.id);
      foldersRestored++;
    }
  }

  // 2. Tags (dedupe by name)
  const existingTags = await tagService.getAll();
  const tagIdMap = new Map<string, string>();
  const existingTagByName = new Map(existingTags.map((tg) => [tg.name, tg.id]));
  let tagsRestored = 0;

  for (const tag of payload.tags || []) {
    const existingId = existingTagByName.get(tag.name);
    if (existingId) {
      tagIdMap.set(tag.id, existingId);
    } else {
      const created = await tagService.create({ name: tag.name, color: tag.color });
      tagIdMap.set(tag.id, created.id);
      existingTagByName.set(created.name, created.id);
      tagsRestored++;
    }
  }

  // 3. Notes (dedupe by title + content)
  const existingNotesRes = await noteService.getAll({ page_size: 500 });
  const existingNoteKeys = new Set(
    (existingNotesRes.notes || []).map((n) => `${n.title}::${(n.content || '').slice(0, 80)}`),
  );
  let notesRestored = 0;

  for (const note of payload.notes || []) {
    const key = `${note.title}::${(note.content || '').slice(0, 80)}`;
    if (existingNoteKeys.has(key)) continue;
    const mappedFolderId = note.folder_id ? folderIdMap.get(note.folder_id) : undefined;
    const mappedTagIds = (note.tags || [])
      .map((tg) => tagIdMap.get(tg.id))
      .filter((id): id is string => Boolean(id));

    await noteService.create({
      title: note.title,
      content: note.content,
      folder_id: mappedFolderId,
      is_pinned: note.is_pinned,
      tag_ids: mappedTagIds.length > 0 ? mappedTagIds : undefined,
    });
    existingNoteKeys.add(key);
    notesRestored++;
  }

  // 4. Ledger transactions via importTransactions (handles account & category creation cleanly)
  const existingTxs = await localLedgerService.listTransactions({ limit: 5000 });
  const existingTxKeys = new Set(
    existingTxs.map(
      (tx) => `${tx.tx_type}|${tx.amount_cents}|${tx.occurred_at.slice(0, 16)}|${tx.merchant || ''}|${tx.note || ''}`,
    ),
  );

  const txsToImport = (payload.transactions || []).filter((tx) => {
    const key = `${tx.tx_type}|${tx.amount_cents}|${tx.occurred_at.slice(0, 16)}|${tx.merchant || ''}|${tx.note || ''}`;
    return !existingTxKeys.has(key);
  });

  let transactionsRestored = 0;
  if (txsToImport.length > 0) {
    transactionsRestored = await localLedgerService.importTransactions(
      txsToImport.map((tx) => ({
        tx_type: tx.tx_type,
        amount_cents: tx.amount_cents,
        category_name: tx.category_name || undefined,
        account_name: tx.account_name || undefined,
        merchant: tx.merchant || undefined,
        note: tx.note || undefined,
        occurred_at: tx.occurred_at,
      })),
    );
  }

  // 5. Preferences (budget, templates, reminders)
  if (payload.budget) saveBudgetConfig(payload.budget);
  if (Array.isArray(payload.templates)) saveTemplates(payload.templates);
  if (Array.isArray(payload.reminders) && payload.reminders.length > 0) {
    try {
      localStorage.setItem('gonote.note.reminders', JSON.stringify(payload.reminders));
    } catch {
      // ignore
    }
  }

  return {
    foldersRestored,
    tagsRestored,
    notesRestored,
    transactionsRestored,
  };
}
