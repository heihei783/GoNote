import { escapeLike, newId, nowIso, type SqliteLike, type SqlValue } from './sql';
import type {
  CategoryBreakdown,
  CreateTransactionInput,
  LedgerAccount,
  LedgerCategory,
  LedgerTransaction,
  MonthlySummary,
  TransactionType,
  TrendGranularity,
  TrendPoint,
} from '../types';

export interface TransactionQuery {
  tx_type?: TransactionType;
  account_id?: string;
  category_id?: string;
  month?: string; // YYYY-MM
  search?: string;
  limit?: number;
  offset?: number;
}

const DEFAULT_ACCOUNTS: Array<{ name: string; account_type: string; icon: string; color: string }> = [
  { name: '微信钱包', account_type: 'wechat', icon: 'chat', color: '#07C160' },
  { name: '支付宝', account_type: 'alipay', icon: 'account_balance_wallet', color: '#1677FF' },
  { name: '现金', account_type: 'cash', icon: 'payments', color: '#F59E0B' },
];

const DEFAULT_CATEGORIES: Array<{ name: string; tx_type: TransactionType; icon: string; color: string }> = [
  { name: '餐饮美食', tx_type: 'expense', icon: 'restaurant', color: '#EF4444' },
  { name: '交通出行', tx_type: 'expense', icon: 'directions_car', color: '#3B82F6' },
  { name: '日用购物', tx_type: 'expense', icon: 'shopping_bag', color: '#8B5CF6' },
  { name: '居住缴费', tx_type: 'expense', icon: 'home', color: '#10B981' },
  { name: '休闲娱乐', tx_type: 'expense', icon: 'sports_esports', color: '#EC4899' },
  { name: '医疗健康', tx_type: 'expense', icon: 'medical_services', color: '#06B6D4' },
  { name: '其他支出', tx_type: 'expense', icon: 'more_horiz', color: '#6B7280' },
  { name: '工资薪酬', tx_type: 'income', icon: 'work', color: '#10B981' },
  { name: '理财收益', tx_type: 'income', icon: 'trending_up', color: '#F59E0B' },
  { name: '其他收入', tx_type: 'income', icon: 'add_circle', color: '#6366F1' },
];

export class LocalLedger {
  private readonly db: SqliteLike;
  private readonly now: () => string;

  constructor(db: SqliteLike, now: () => string = nowIso) {
    this.db = db;
    this.now = now;
  }

  private async tx<T>(work: () => Promise<T>): Promise<T> {
    await this.db.run('BEGIN');
    try {
      const res = await work();
      await this.db.run('COMMIT');
      return res;
    } catch (err) {
      try {
        await this.db.run('ROLLBACK');
      } catch {
        // ignore rollback failure
      }
      throw err;
    }
  }

  async ensureDefaults(userId: string): Promise<void> {
    const now = this.now();
    // Clean up any historical duplicates created by concurrent initialization on older builds
    await this.db.run(
      `DELETE FROM ledger_accounts
        WHERE user_id = ? AND deleted_at IS NULL
          AND id NOT IN (
            SELECT MIN(id) FROM ledger_accounts WHERE user_id = ? AND deleted_at IS NULL GROUP BY name
          )
          AND id NOT IN (SELECT DISTINCT account_id FROM ledger_transactions WHERE deleted_at IS NULL)`,
      [userId, userId],
    );
    await this.db.run(
      `DELETE FROM ledger_categories
        WHERE user_id = ? AND deleted_at IS NULL
          AND id NOT IN (
            SELECT MIN(id) FROM ledger_categories WHERE user_id = ? AND deleted_at IS NULL GROUP BY tx_type, name
          )
          AND id NOT IN (SELECT DISTINCT category_id FROM ledger_transactions WHERE category_id IS NOT NULL AND deleted_at IS NULL)`,
      [userId, userId],
    );

    const acctRows = await this.db.all<{ cnt: number }>(
      'SELECT COUNT(*) AS cnt FROM ledger_accounts WHERE user_id = ? AND deleted_at IS NULL',
      [userId],
    );
    if (Number(acctRows[0]?.cnt ?? 0) === 0) {
      for (const a of DEFAULT_ACCOUNTS) {
        await this.db.run(
          `INSERT INTO ledger_accounts (id, user_id, name, account_type, balance_cents, icon, color, created_at, updated_at)
           VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?)`,
          [newId(), userId, a.name, a.account_type, a.icon, a.color, now, now],
        );
      }
    }

    const catRows = await this.db.all<{ cnt: number }>(
      'SELECT COUNT(*) AS cnt FROM ledger_categories WHERE user_id = ? AND deleted_at IS NULL',
      [userId],
    );
    if (Number(catRows[0]?.cnt ?? 0) === 0) {
      for (const c of DEFAULT_CATEGORIES) {
        await this.db.run(
          `INSERT INTO ledger_categories (id, user_id, name, tx_type, icon, color, is_default, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
          [newId(), userId, c.name, c.tx_type, c.icon, c.color, now],
        );
      }
    }
  }

  async listAccounts(userId: string): Promise<LedgerAccount[]> {
    return this.db.all<LedgerAccount>(
      `SELECT id, name, account_type, balance_cents, icon, color, created_at, updated_at
         FROM ledger_accounts
        WHERE user_id = ? AND deleted_at IS NULL
        ORDER BY created_at ASC`,
      [userId],
    );
  }

  async createAccount(
    userId: string,
    input: { name: string; account_type?: string; balance_cents?: number; icon?: string; color?: string },
  ): Promise<LedgerAccount> {
    const name = input.name.trim();
    if (!name) throw new Error('Account name is required');
    const id = newId();
    const now = this.now();
    const balance = Math.trunc(input.balance_cents ?? 0);
    const accountType = input.account_type ?? 'cash';

    await this.db.run(
      `INSERT INTO ledger_accounts (id, user_id, name, account_type, balance_cents, icon, color, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, userId, name, accountType, balance, input.icon ?? null, input.color ?? null, now, now],
    );

    return {
      id,
      name,
      account_type: accountType,
      balance_cents: balance,
      icon: input.icon,
      color: input.color,
      created_at: now,
      updated_at: now,
    };
  }

  async listCategories(userId: string, txType?: TransactionType): Promise<LedgerCategory[]> {
    const params: SqlValue[] = [userId];
    let sql = `SELECT id, name, tx_type, icon, color, is_default
                 FROM ledger_categories
                WHERE user_id = ? AND deleted_at IS NULL`;
    if (txType) {
      sql += ' AND tx_type = ?';
      params.push(txType);
    }
    sql += ' ORDER BY is_default DESC, created_at ASC';

    const rows = await this.db.all<{
      id: string;
      name: string;
      tx_type: TransactionType;
      icon: string | null;
      color: string | null;
      is_default: number;
    }>(sql, params);

    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      tx_type: r.tx_type,
      icon: r.icon ?? undefined,
      color: r.color ?? undefined,
      is_default: r.is_default === 1,
    }));
  }

  async createTransaction(userId: string, input: CreateTransactionInput): Promise<LedgerTransaction> {
    const amountCents = Math.trunc(input.amount_cents);
    if (!Number.isFinite(amountCents) || amountCents <= 0) {
      throw new Error('Amount must be greater than 0');
    }
    if (input.tx_type !== 'expense' && input.tx_type !== 'income') {
      throw new Error('Invalid transaction type');
    }

    const id = newId();
    const now = this.now();
    const occurredAt = input.occurred_at ?? now;
    const delta = input.tx_type === 'income' ? amountCents : -amountCents;

    await this.tx(async () => {
      const acct = await this.db.all<{ id: string }>(
        'SELECT id FROM ledger_accounts WHERE id = ? AND user_id = ? AND deleted_at IS NULL',
        [input.account_id, userId],
      );
      if (acct.length === 0) throw new Error('Account not found');

      if (input.category_id) {
        const cat = await this.db.all<{ id: string }>(
          'SELECT id FROM ledger_categories WHERE id = ? AND user_id = ? AND deleted_at IS NULL',
          [input.category_id, userId],
        );
        if (cat.length === 0) throw new Error('Category not found');
      }

      await this.db.run(
        `INSERT INTO ledger_transactions
           (id, user_id, account_id, category_id, tx_type, amount_cents, merchant, note, occurred_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          userId,
          input.account_id,
          input.category_id ?? null,
          input.tx_type,
          amountCents,
          input.merchant?.trim() || null,
          input.note?.trim() || null,
          occurredAt,
          now,
          now,
        ],
      );

      await this.db.run(
        `UPDATE ledger_accounts
            SET balance_cents = balance_cents + ?, updated_at = ?, dirty = 1, version = version + 1
          WHERE id = ? AND user_id = ?`,
        [delta, now, input.account_id, userId],
      );
    });

    const rows = await this.db.all<LedgerTransaction>(
      `SELECT t.id, t.account_id, a.name AS account_name,
              t.category_id, c.name AS category_name, c.icon AS category_icon, c.color AS category_color,
              t.tx_type, t.amount_cents, t.merchant, t.note, t.occurred_at, t.created_at, t.updated_at
         FROM ledger_transactions t
         LEFT JOIN ledger_accounts a ON a.id = t.account_id
         LEFT JOIN ledger_categories c ON c.id = t.category_id
        WHERE t.id = ? AND t.user_id = ? AND t.deleted_at IS NULL`,
      [id, userId],
    );
    if (rows.length === 0) throw new Error('Failed to load created transaction');
    return rows[0];
  }

  async deleteTransaction(userId: string, txId: string): Promise<void> {
    const now = this.now();
    await this.tx(async () => {
      const rows = await this.db.all<{ account_id: string; tx_type: TransactionType; amount_cents: number }>(
        `SELECT account_id, tx_type, amount_cents
           FROM ledger_transactions
          WHERE id = ? AND user_id = ? AND deleted_at IS NULL`,
        [txId, userId],
      );
      if (rows.length === 0) throw new Error('Transaction not found');

      const row = rows[0];
      const reversal = row.tx_type === 'income' ? -row.amount_cents : row.amount_cents;

      await this.db.run(
        `UPDATE ledger_transactions
            SET deleted_at = ?, updated_at = ?, dirty = 1, version = version + 1
          WHERE id = ? AND user_id = ?`,
        [now, now, txId, userId],
      );

      await this.db.run(
        `UPDATE ledger_accounts
            SET balance_cents = balance_cents + ?, updated_at = ?, dirty = 1, version = version + 1
          WHERE id = ? AND user_id = ?`,
        [reversal, now, row.account_id, userId],
      );
    });
  }

  async listTransactions(userId: string, query: TransactionQuery = {}): Promise<LedgerTransaction[]> {
    const where: string[] = ['t.user_id = ?', 't.deleted_at IS NULL'];
    const params: SqlValue[] = [userId];

    if (query.tx_type) {
      where.push('t.tx_type = ?');
      params.push(query.tx_type);
    }
    if (query.account_id) {
      where.push('t.account_id = ?');
      params.push(query.account_id);
    }
    if (query.category_id) {
      where.push('t.category_id = ?');
      params.push(query.category_id);
    }
    if (query.month) {
      where.push("substr(t.occurred_at, 1, 7) = ?");
      params.push(query.month);
    }
    if (query.search && query.search.trim() !== '') {
      const pat = `%${escapeLike(query.search.trim())}%`;
      where.push("(t.merchant LIKE ? ESCAPE '\\' OR t.note LIKE ? ESCAPE '\\')");
      params.push(pat, pat);
    }

    const limit = Math.min(Math.max(query.limit ?? 100, 1), 500);
    const offset = Math.max(query.offset ?? 0, 0);
    params.push(limit, offset);

    return this.db.all<LedgerTransaction>(
      `SELECT t.id, t.account_id, a.name AS account_name,
              t.category_id, c.name AS category_name, c.icon AS category_icon, c.color AS category_color,
              t.tx_type, t.amount_cents, t.merchant, t.note, t.occurred_at, t.created_at, t.updated_at
         FROM ledger_transactions t
         LEFT JOIN ledger_accounts a ON a.id = t.account_id
         LEFT JOIN ledger_categories c ON c.id = t.category_id
        WHERE ${where.join(' AND ')}
        ORDER BY t.occurred_at DESC, t.created_at DESC
        LIMIT ? OFFSET ?`,
      params,
    );
  }

  async getMonthlySummary(userId: string, month: string): Promise<MonthlySummary> {
    const totals = await this.db.all<{ tx_type: TransactionType; total: number; cnt: number }>(
      `SELECT tx_type, COALESCE(SUM(amount_cents), 0) AS total, COUNT(*) AS cnt
         FROM ledger_transactions
        WHERE user_id = ? AND deleted_at IS NULL AND substr(occurred_at, 1, 7) = ?
        GROUP BY tx_type`,
      [userId, month],
    );

    let totalIncome = 0;
    let totalExpense = 0;
    let txCount = 0;
    for (const row of totals) {
      txCount += Number(row.cnt);
      if (row.tx_type === 'income') totalIncome = Number(row.total);
      if (row.tx_type === 'expense') totalExpense = Number(row.total);
    }

    const catRows = await this.db.all<{
      category_id: string | null;
      category_name: string | null;
      category_color: string | null;
      total_cents: number;
      tx_count: number;
    }>(
      `SELECT t.category_id,
              COALESCE(c.name, '未分类') AS category_name,
              c.color AS category_color,
              COALESCE(SUM(t.amount_cents), 0) AS total_cents,
              COUNT(*) AS tx_count
         FROM ledger_transactions t
         LEFT JOIN ledger_categories c ON c.id = t.category_id
        WHERE t.user_id = ? AND t.deleted_at IS NULL AND t.tx_type = 'expense' AND substr(t.occurred_at, 1, 7) = ?
        GROUP BY t.category_id, c.name, c.color
        ORDER BY total_cents DESC`,
      [userId, month],
    );

    const byCategory: CategoryBreakdown[] = catRows.map((r) => {
      const total = Number(r.total_cents);
      return {
        category_id: r.category_id ?? '',
        category_name: r.category_name ?? '未分类',
        category_color: r.category_color ?? undefined,
        total_cents: total,
        tx_count: Number(r.tx_count),
        percentage: totalExpense > 0 ? Math.round((total / totalExpense) * 1000) / 10 : 0,
      };
    });

    return {
      month,
      total_income_cents: totalIncome,
      total_expense_cents: totalExpense,
      net_cents: totalIncome - totalExpense,
      tx_count: txCount,
      by_category: byCategory,
    };
  }

  async deleteAccount(userId: string, accountId: string): Promise<void> {
    const accounts = await this.listAccounts(userId);
    if (accounts.length <= 1) {
      throw new Error('At least one account must be kept');
    }
    const txRows = await this.db.all<{ cnt: number }>(
      'SELECT COUNT(*) AS cnt FROM ledger_transactions WHERE account_id = ? AND user_id = ? AND deleted_at IS NULL',
      [accountId, userId],
    );
    if (Number(txRows[0]?.cnt ?? 0) > 0) {
      throw new Error('Cannot delete an account that still has transactions');
    }
    const now = this.now();
    await this.db.run(
      'UPDATE ledger_accounts SET deleted_at = ?, updated_at = ?, dirty = 1, version = version + 1 WHERE id = ? AND user_id = ?',
      [now, now, accountId, userId],
    );
  }

  async createCategory(
    userId: string,
    input: { name: string; tx_type: TransactionType; icon?: string; color?: string },
  ): Promise<LedgerCategory> {
    const name = input.name.trim();
    if (!name) throw new Error('Category name is required');
    const existing = await this.db.all<{ id: string }>(
      'SELECT id FROM ledger_categories WHERE user_id = ? AND tx_type = ? AND name = ? AND deleted_at IS NULL',
      [userId, input.tx_type, name],
    );
    if (existing.length > 0) {
      throw new Error('Category already exists');
    }
    const id = newId();
    const now = this.now();
    const icon = input.icon ?? (input.tx_type === 'income' ? 'trending_up' : 'sell');
    const color = input.color ?? (input.tx_type === 'income' ? '#10B981' : '#8B7BFF');

    await this.db.run(
      `INSERT INTO ledger_categories (id, user_id, name, tx_type, icon, color, is_default, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
      [id, userId, name, input.tx_type, icon, color, now],
    );

    return { id, name, tx_type: input.tx_type, icon, color, is_default: false };
  }

  async deleteCategory(userId: string, categoryId: string): Promise<void> {
    const now = this.now();
    await this.db.run(
      'UPDATE ledger_categories SET deleted_at = ?, dirty = 1, version = version + 1 WHERE id = ? AND user_id = ?',
      [now, categoryId, userId],
    );
  }

  async getTrendStats(userId: string, granularity: TrendGranularity): Promise<TrendPoint[]> {
    const now = new Date();
    const buckets: Array<{ key: string; label: string }> = [];
    let prefixLen = 7;

    if (granularity === 'week') {
      prefixLen = 10; // YYYY-MM-DD
      for (let i = 6; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        buckets.push({ key, label: key.slice(5) });
      }
    } else if (granularity === 'month') {
      prefixLen = 7; // YYYY-MM
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        buckets.push({ key, label: `${String(d.getFullYear()).slice(2)}/${String(d.getMonth() + 1).padStart(2, '0')}` });
      }
    } else {
      prefixLen = 4; // YYYY
      for (let i = 4; i >= 0; i--) {
        const y = String(now.getFullYear() - i);
        buckets.push({ key: y, label: y });
      }
    }

    const minKey = buckets[0].key;
    const rows = await this.db.all<{ bucket: string; tx_type: TransactionType; total: number }>(
      `SELECT substr(occurred_at, 1, ?) AS bucket, tx_type, COALESCE(SUM(amount_cents), 0) AS total
         FROM ledger_transactions
        WHERE user_id = ? AND deleted_at IS NULL AND substr(occurred_at, 1, ?) >= ?
        GROUP BY bucket, tx_type`,
      [prefixLen, userId, prefixLen, minKey],
    );

    const map = new Map<string, { income: number; expense: number }>();
    for (const r of rows) {
      const entry = map.get(r.bucket) ?? { income: 0, expense: 0 };
      if (r.tx_type === 'income') entry.income = Number(r.total);
      if (r.tx_type === 'expense') entry.expense = Number(r.total);
      map.set(r.bucket, entry);
    }

    return buckets.map((b) => {
      const val = map.get(b.key);
      return {
        label: b.label,
        income_cents: val?.income ?? 0,
        expense_cents: val?.expense ?? 0,
      };
    });
  }
}
