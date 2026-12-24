import type { TransactionType } from '../types';

export interface LedgerTemplate {
  id: string;
  name: string;
  txType: TransactionType;
  amountCents: number;
  categoryName: string;
  accountName?: string;
  note?: string;
  /** When true, automatically posts once per month on or after `recurringDay`. */
  isRecurring: boolean;
  /** Day of month (1..28) for recurring bills. */
  recurringDay?: number;
  /** Last YYYY-MM month this recurring bill was applied. */
  lastAppliedMonth?: string;
}

const TEMPLATES_KEY = 'gonote.ledger.templates.v1';

const DEFAULT_TEMPLATES: LedgerTemplate[] = [
  {
    id: 'tpl-breakfast',
    name: '早餐',
    txType: 'expense',
    amountCents: 1200,
    categoryName: '餐饮',
    note: '日常早餐',
    isRecurring: false,
  },
  {
    id: 'tpl-commute',
    name: '地铁通勤',
    txType: 'expense',
    amountCents: 400,
    categoryName: '交通',
    note: '地铁出行',
    isRecurring: false,
  },
  {
    id: 'tpl-coffee',
    name: '咖啡奶茶',
    txType: 'expense',
    amountCents: 1800,
    categoryName: '餐饮',
    note: '下午茶',
    isRecurring: false,
  },
];

export function listTemplates(): LedgerTemplate[] {
  try {
    const raw = localStorage.getItem(TEMPLATES_KEY);
    if (!raw) return [...DEFAULT_TEMPLATES];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...DEFAULT_TEMPLATES];
    return parsed as LedgerTemplate[];
  } catch {
    return [...DEFAULT_TEMPLATES];
  }
}

export function saveTemplates(templates: LedgerTemplate[]): void {
  try {
    localStorage.setItem(TEMPLATES_KEY, JSON.stringify(templates));
  } catch {
    // ignore
  }
}

export function addTemplate(input: Omit<LedgerTemplate, 'id'>): LedgerTemplate {
  const list = listTemplates();
  const created: LedgerTemplate = {
    ...input,
    id: `tpl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  };
  saveTemplates([...list, created]);
  return created;
}

export function removeTemplate(id: string): LedgerTemplate[] {
  const next = listTemplates().filter((item) => item.id !== id);
  saveTemplates(next);
  return next;
}

export function getDueRecurringTemplates(now: Date = new Date()): LedgerTemplate[] {
  const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const todayDay = now.getDate();
  return listTemplates().filter((tpl) => {
    if (!tpl.isRecurring) return false;
    const dueDay = Math.min(28, Math.max(1, tpl.recurringDay ?? 1));
    return todayDay >= dueDay && tpl.lastAppliedMonth !== monthKey;
  });
}

export function markRecurringTemplateApplied(id: string, monthKey: string): void {
  const list = listTemplates().map((tpl) =>
    tpl.id === id ? { ...tpl, lastAppliedMonth: monthKey } : tpl,
  );
  saveTemplates(list);
}
