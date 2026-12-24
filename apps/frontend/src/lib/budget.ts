export interface BudgetConfig {
  /** Monthly overall expense limit in cents. 0 means unset. */
  monthlyLimitCents: number;
  /** Optional per-category expense limit in cents, keyed by category name. */
  categoryLimitsCents: Record<string, number>;
}

export type BudgetStatus = 'unset' | 'safe' | 'warning' | 'exceeded';

export interface BudgetProgress {
  limitCents: number;
  spentCents: number;
  remainingCents: number;
  ratio: number; // 0..N
  percent: number; // 0..100 clamped for bar width
  status: BudgetStatus;
}

const BUDGET_STORAGE_KEY = 'gonote.ledger.budget.v1';

const DEFAULT_BUDGET: BudgetConfig = {
  monthlyLimitCents: 0,
  categoryLimitsCents: {},
};

export function getBudgetConfig(): BudgetConfig {
  try {
    const raw = localStorage.getItem(BUDGET_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_BUDGET, categoryLimitsCents: {} };
    const parsed = JSON.parse(raw) as Partial<BudgetConfig>;
    return {
      monthlyLimitCents:
        typeof parsed.monthlyLimitCents === 'number' && parsed.monthlyLimitCents >= 0
          ? Math.round(parsed.monthlyLimitCents)
          : 0,
      categoryLimitsCents:
        parsed.categoryLimitsCents && typeof parsed.categoryLimitsCents === 'object'
          ? Object.fromEntries(
              Object.entries(parsed.categoryLimitsCents).filter(
                ([k, v]) => typeof k === 'string' && typeof v === 'number' && v > 0,
              ),
            )
          : {},
    };
  } catch {
    return { ...DEFAULT_BUDGET, categoryLimitsCents: {} };
  }
}

export function saveBudgetConfig(config: BudgetConfig): void {
  try {
    localStorage.setItem(BUDGET_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
}

export function computeBudgetProgress(spentCents: number, limitCents: number): BudgetProgress {
  const safeSpent = Math.max(0, Math.round(spentCents));
  const safeLimit = Math.max(0, Math.round(limitCents));
  if (safeLimit <= 0) {
    return {
      limitCents: 0,
      spentCents: safeSpent,
      remainingCents: 0,
      ratio: 0,
      percent: 0,
      status: 'unset',
    };
  }
  const ratio = safeSpent / safeLimit;
  const remainingCents = safeLimit - safeSpent;
  let status: BudgetStatus = 'safe';
  if (ratio >= 1) status = 'exceeded';
  else if (ratio >= 0.8) status = 'warning';

  return {
    limitCents: safeLimit,
    spentCents: safeSpent,
    remainingCents,
    ratio,
    percent: Math.min(100, Math.round(ratio * 100)),
    status,
  };
}
