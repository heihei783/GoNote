import { beforeEach, describe, expect, it } from 'vitest';
import { computeBudgetProgress, getBudgetConfig, saveBudgetConfig } from '../src/lib/budget';
import {
  addTemplate,
  getDueRecurringTemplates,
  listTemplates,
  markRecurringTemplateApplied,
  removeTemplate,
} from '../src/lib/templates';
import { clearAppPinLock, isAppLockEnabled, setAppPinLock, verifyAppPin } from '../src/lib/appLock';
import { openBackupEnvelope, sealBackupPayload, type GoNoteBackupPayload } from '../src/lib/backup';
import { consumeTopBackHandler, hasActiveBackHandlers, pushBackHandler } from '../src/lib/backStack';

// Minimal in-memory localStorage polyfill for Node Vitest environment
const memoryStorage = new Map<string, string>();
if (typeof globalThis.localStorage === 'undefined') {
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (k: string) => memoryStorage.get(k) ?? null,
      setItem: (k: string, v: string) => memoryStorage.set(k, v),
      removeItem: (k: string) => memoryStorage.delete(k),
      clear: () => memoryStorage.clear(),
    },
    configurable: true,
  });
}

describe('Budget utilities', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('computes safe, warning, and exceeded progress accurately', () => {
    expect(computeBudgetProgress(5000, 0).status).toBe('unset');
    expect(computeBudgetProgress(5000, 10000)).toMatchObject({
      percent: 50,
      remainingCents: 5000,
      status: 'safe',
    });
    expect(computeBudgetProgress(8500, 10000)).toMatchObject({
      percent: 85,
      remainingCents: 1500,
      status: 'warning',
    });
    expect(computeBudgetProgress(12000, 10000)).toMatchObject({
      percent: 100,
      remainingCents: -2000,
      status: 'exceeded',
    });
  });

  it('persists and reads budget config', () => {
    saveBudgetConfig({ monthlyLimitCents: 300000, categoryLimitsCents: { 餐饮: 120000 } });
    expect(getBudgetConfig()).toEqual({
      monthlyLimitCents: 300000,
      categoryLimitsCents: { 餐饮: 120000 },
    });
  });
});

describe('Templates & recurring bills', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('creates, detects due recurring bills, and marks them applied', () => {
    const initialCount = listTemplates().length;
    const tpl = addTemplate({
      name: '房租',
      txType: 'expense',
      amountCents: 250000,
      categoryName: '住房',
      isRecurring: true,
      recurringDay: 5,
    });
    expect(listTemplates().length).toBe(initialCount + 1);

    const beforeDue = getDueRecurringTemplates(new Date(2026, 11, 3));
    expect(beforeDue.some((t) => t.id === tpl.id)).toBe(false);

    const onDue = getDueRecurringTemplates(new Date(2026, 11, 6));
    expect(onDue.some((t) => t.id === tpl.id)).toBe(true);

    markRecurringTemplateApplied(tpl.id, '2026-12');
    const afterApplied = getDueRecurringTemplates(new Date(2026, 11, 10));
    expect(afterApplied.some((t) => t.id === tpl.id)).toBe(false);

    removeTemplate(tpl.id);
    expect(listTemplates().some((t) => t.id === tpl.id)).toBe(false);
  });
});

describe('App privacy PIN lock', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('sets, verifies, rejects wrong PIN, and clears lock', async () => {
    expect(isAppLockEnabled()).toBe(false);
    await expect(setAppPinLock('12')).rejects.toThrow();

    await setAppPinLock('2468');
    expect(isAppLockEnabled()).toBe(true);
    expect(await verifyAppPin('2468')).toBe(true);
    expect(await verifyAppPin('0000')).toBe(false);

    clearAppPinLock();
    expect(isAppLockEnabled()).toBe(false);
  });
});

describe('Encrypted & plain .gonote backup envelope', () => {
  const samplePayload: GoNoteBackupPayload = {
    version: 1,
    exportedAt: '2026-12-24T00:00:00.000Z',
    folders: [],
    tags: [],
    notes: [],
    accounts: [],
    categories: [],
    transactions: [],
    budget: { monthlyLimitCents: 200000, categoryLimitsCents: {} },
    templates: [],
    reminders: [],
  };

  it('round-trips plain backup cleanly', async () => {
    const raw = await sealBackupPayload(samplePayload);
    const parsed = await openBackupEnvelope(raw);
    expect(parsed.budget.monthlyLimitCents).toBe(200000);
  });

  it('encrypts with AES-GCM and rejects wrong password', async () => {
    const raw = await sealBackupPayload(samplePayload, 'my-secret-pass');
    expect(raw).not.toContain('200000');
    await expect(openBackupEnvelope(raw)).rejects.toThrow('请输入解密密码');
    await expect(openBackupEnvelope(raw, 'wrong-pass')).rejects.toThrow('解密失败');

    const restored = await openBackupEnvelope(raw, 'my-secret-pass');
    expect(restored.budget.monthlyLimitCents).toBe(200000);
  });
});

describe('Android LIFO back-stack', () => {
  it('consumes overlays in LIFO order and supports cleanup', () => {
    const order: string[] = [];
    const removeA = pushBackHandler(() => order.push('A'));
    pushBackHandler(() => order.push('B'));
    const removeC = pushBackHandler(() => order.push('C'));

    expect(hasActiveBackHandlers()).toBe(true);
    removeC(); // removed before back pressed

    expect(consumeTopBackHandler()).toBe(true);
    expect(order).toEqual(['B']);
    expect(consumeTopBackHandler()).toBe(true);
    expect(order).toEqual(['B', 'A']);
    expect(consumeTopBackHandler()).toBe(false);
    expect(hasActiveBackHandlers()).toBe(false);
    removeA(); // safe double cleanup
  });
});
