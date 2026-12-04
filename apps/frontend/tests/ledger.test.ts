import { describe, it, expect, beforeEach } from 'vitest';
import { LocalVault } from '../src/data/vault';
import { LocalLedger } from '../src/data/ledger';
import { transactionsToCSV, transactionsToJSON } from '../src/lib/export';
import { parseImportedBills, parseImportedBillsAsync } from '../src/lib/import';
import * as XLSX from 'xlsx';
import { createNodeDriver } from './support/nodeDriver';

describe('LocalLedger & Export', () => {
  let vault: LocalVault;
  let ledger: LocalLedger;
  let userId: string;

  beforeEach(async () => {
    const db = createNodeDriver();
    vault = await LocalVault.open(db);
    const res = await vault.register('ledger@example.com', 'password123');
    userId = res.userId;
    ledger = new LocalLedger(vault.rawDb);
    await ledger.ensureDefaults(userId);
  });

  it('seeds default accounts and categories idempotently', async () => {
    const accounts = await ledger.listAccounts(userId);
    const categories = await ledger.listCategories(userId);
    expect(accounts.length).toBe(3);
    expect(categories.length).toBeGreaterThanOrEqual(10);

    await ledger.ensureDefaults(userId);
    expect((await ledger.listAccounts(userId)).length).toBe(3);
  });

  it('updates account balance atomically on create and delete', async () => {
    const accounts = await ledger.listAccounts(userId);
    const categories = await ledger.listCategories(userId, 'expense');
    const incomeCats = await ledger.listCategories(userId, 'income');

    const wechat = accounts[0];
    await ledger.createTransaction(userId, {
      account_id: wechat.id,
      category_id: incomeCats[0].id,
      tx_type: 'income',
      amount_cents: 50000, // 500.00
      merchant: '工资',
      occurred_at: '2026-12-01T09:00:00.000Z',
    });

    const expenseTx = await ledger.createTransaction(userId, {
      account_id: wechat.id,
      category_id: categories[0].id,
      tx_type: 'expense',
      amount_cents: 3550, // 35.50
      merchant: '午餐, 含饮料',
      note: '加班餐',
      occurred_at: '2026-12-02T12:30:00.000Z',
    });

    const updatedAccounts = await ledger.listAccounts(userId);
    expect(updatedAccounts[0].balance_cents).toBe(46450);

    const summary = await ledger.getMonthlySummary(userId, '2026-12');
    expect(summary.total_income_cents).toBe(50000);
    expect(summary.total_expense_cents).toBe(3550);
    expect(summary.net_cents).toBe(46450);
    expect(summary.by_category.length).toBe(1);
    expect(summary.by_category[0].percentage).toBe(100);

    const txs = await ledger.listTransactions(userId, { month: '2026-12' });
    const csv = transactionsToCSV(txs);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"午餐, 含饮料"');

    const json = transactionsToJSON(txs, summary);
    const parsed = JSON.parse(json);
    expect(parsed.schema_version).toBe(2);
    expect(parsed.transactions.length).toBe(2);

    await ledger.deleteTransaction(userId, expenseTx.id);
    const afterDelete = await ledger.listAccounts(userId);
    expect(afterDelete[0].balance_cents).toBe(50000);

    const csvParsed = parseImportedBills('bills.csv', csv);
    expect(csvParsed.length).toBe(2);

    const jsonParsed = parseImportedBills('bills.json', json);
    expect(jsonParsed.length).toBe(2);

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
      ['交易时间', '收/支', '交易类型', '支付方式', '金额(元)', '交易对方', '备注'],
      ['2026-12-04 12:00:00', '支出', '餐饮美食', '微信钱包', '28.50', '麦当劳', '午餐'],
      ['2026-12-04 13:00:00', '转账', '转账-转入', '微信钱包', '+100.00', '朋友', '转账收款'],
      ['2026-12-04 13:10:00', '其他', '投资理财', '余额宝', '100.00', '余额宝-自动转入', '转入余额宝'],
      ['2026-12-04 13:15:00', '中性交易', '零钱提现', '微信钱包', '100.00', '银行卡', '提现'],
    ]);
    XLSX.utils.book_append_sheet(wb, ws, '账单');
    const xlsxBuf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    const xlsxParsed = await parseImportedBillsAsync('wechat.xlsx', xlsxBuf);
    expect(xlsxParsed.length).toBe(2);
    expect(xlsxParsed[0].amount_cents).toBe(2850);
    expect(xlsxParsed[0].tx_type).toBe('expense');
    expect(xlsxParsed[1].amount_cents).toBe(10000);
    expect(xlsxParsed[1].tx_type).toBe('income');

    // Historical occurred_at older than existing records must still load cleanly
    const olderTx = await ledger.createTransaction(userId, {
      account_id: wechat.id,
      tx_type: 'expense',
      amount_cents: 1200,
      merchant: '历史账单',
      occurred_at: '2020-01-01T10:00:00.000Z',
    });
    expect(olderTx.merchant).toBe('历史账单');
  });
});
