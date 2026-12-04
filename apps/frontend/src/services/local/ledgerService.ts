import { LocalLedger, type TransactionQuery } from '../../data/ledger';
import type { ImportedTransactionItem } from '../../lib/import';
import { connect } from './context';
import type {
  CreateTransactionInput,
  LedgerAccount,
  LedgerCategory,
  LedgerTransaction,
  MonthlySummary,
  TransactionType,
  TrendGranularity,
  TrendPoint,
} from '../../types';

// Serialize ensureDefaults per userId so parallel Promise.all() calls never seed duplicates.
const initLocks = new Map<string, Promise<void>>();

async function getLedger(): Promise<{ ledger: LocalLedger; userId: string }> {
  const { vault, userId } = await connect();
  const ledger = new LocalLedger(vault.rawDb);

  let lock = initLocks.get(userId);
  if (!lock) {
    lock = ledger.ensureDefaults(userId).catch((err) => {
      initLocks.delete(userId);
      throw err;
    });
    initLocks.set(userId, lock);
  }
  await lock;

  return { ledger, userId };
}

export const localLedgerService = {
  async getAccounts(): Promise<LedgerAccount[]> {
    const { ledger, userId } = await getLedger();
    return ledger.listAccounts(userId);
  },

  async createAccount(input: {
    name: string;
    account_type?: string;
    balance_cents?: number;
    color?: string;
  }): Promise<LedgerAccount> {
    const { ledger, userId } = await getLedger();
    return ledger.createAccount(userId, input);
  },

  async deleteAccount(id: string): Promise<void> {
    const { ledger, userId } = await getLedger();
    return ledger.deleteAccount(userId, id);
  },

  async getCategories(txType?: TransactionType): Promise<LedgerCategory[]> {
    const { ledger, userId } = await getLedger();
    return ledger.listCategories(userId, txType);
  },

  async createCategory(input: {
    name: string;
    tx_type: TransactionType;
    color?: string;
    icon?: string;
  }): Promise<LedgerCategory> {
    const { ledger, userId } = await getLedger();
    return ledger.createCategory(userId, input);
  },

  async deleteCategory(id: string): Promise<void> {
    const { ledger, userId } = await getLedger();
    return ledger.deleteCategory(userId, id);
  },

  async createTransaction(input: CreateTransactionInput): Promise<LedgerTransaction> {
    const { ledger, userId } = await getLedger();
    return ledger.createTransaction(userId, input);
  },

  async deleteTransaction(id: string): Promise<void> {
    const { ledger, userId } = await getLedger();
    return ledger.deleteTransaction(userId, id);
  },

  async listTransactions(query?: TransactionQuery): Promise<LedgerTransaction[]> {
    const { ledger, userId } = await getLedger();
    return ledger.listTransactions(userId, query);
  },

  async getMonthlySummary(month: string): Promise<MonthlySummary> {
    const { ledger, userId } = await getLedger();
    return ledger.getMonthlySummary(userId, month);
  },

  async getTrendStats(granularity: TrendGranularity): Promise<TrendPoint[]> {
    const { ledger, userId } = await getLedger();
    return ledger.getTrendStats(userId, granularity);
  },

  async importTransactions(items: ImportedTransactionItem[]): Promise<number> {
    const { ledger, userId } = await getLedger();
    let accounts = await ledger.listAccounts(userId);
    const categories = await ledger.listCategories(userId);

    const accountByName = new Map(accounts.map((a) => [a.name, a.id]));
    const categoryByKey = new Map(categories.map((c) => [`${c.tx_type}:${c.name}`, c.id]));

    let imported = 0;
    for (const item of items) {
      let acctId = item.account_name ? accountByName.get(item.account_name) : undefined;
      if (!acctId && item.account_name) {
        const createdAcct = await ledger.createAccount(userId, { name: item.account_name });
        accountByName.set(createdAcct.name, createdAcct.id);
        acctId = createdAcct.id;
        accounts = [...accounts, createdAcct];
      }
      if (!acctId) {
        acctId = accounts[0]?.id;
      }
      if (!acctId) continue;

      let catId = item.category_name
        ? categoryByKey.get(`${item.tx_type}:${item.category_name}`)
        : undefined;
      if (!catId && item.category_name) {
        const createdCat = await ledger.createCategory(userId, {
          name: item.category_name,
          tx_type: item.tx_type,
        });
        categoryByKey.set(`${item.tx_type}:${createdCat.name}`, createdCat.id);
        catId = createdCat.id;
      }

      await ledger.createTransaction(userId, {
        account_id: acctId,
        category_id: catId,
        tx_type: item.tx_type,
        amount_cents: item.amount_cents,
        merchant: item.merchant,
        note: item.note,
        occurred_at: item.occurred_at,
      });
      imported++;
    }
    return imported;
  },
};
