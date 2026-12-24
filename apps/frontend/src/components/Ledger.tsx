import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import toast from 'react-hot-toast';
import { localLedgerService } from '../services/local/ledgerService';
import {
  formatCents,
  transactionsToCSV,
  transactionsToJSON,
  triggerBrowserDownload,
} from '../lib/export';
import { isSpreadsheetFilename, parseImportedBillsAsync } from '../lib/import';
import { useI18n } from '../i18n/I18nContext';
import CollapsibleSection from './CollapsibleSection';
import { SelectMenu } from './ui/SelectMenu';
import { CategoryPieChart, type PieSlice } from './ui/CategoryPieChart';
import { SwipeableRow } from './ui/SwipeableRow';
import { AiReportModal } from './ui/AiReportModal';
import { CalendarJournalModal } from './ui/CalendarJournalModal';
import { BudgetPanel, QuickTemplatesPanel } from './ui/LedgerExtras';
import { getBudgetConfig, type BudgetConfig } from '../lib/budget';
import {
  getDueRecurringTemplates,
  listTemplates,
  markRecurringTemplateApplied,
  type LedgerTemplate,
} from '../lib/templates';
import { hapticLight, hapticSuccess } from '../lib/haptics';
import { useBackHandler } from '../lib/backStack';
import { useHorizontalSwipe } from '../lib/useSwipeNav';

type LedgerViewTab = 'bills' | 'stats' | 'manage';
const LEDGER_TABS: LedgerViewTab[] = ['bills', 'stats', 'manage'];

const EXPENSE_PIE_PALETTE = [
  '#EF4444', // 鲜红
  '#F59E0B', // 琥珀金
  '#8B5CF6', // 紫罗兰
  '#06B6D4', // 青色
  '#EC4899', // 樱花粉
  '#10B981', // 翠绿
  '#F97316', // 橙色
  '#3B82F6', // 亮蓝
];

const INCOME_PIE_PALETTE = [
  '#06B6D4', // 青色
  '#10B981', // 翠绿
  '#8B5CF6', // 紫罗兰
  '#F59E0B', // 琥珀金
  '#3B82F6', // 亮蓝
  '#EC4899', // 樱花粉
  '#14B8A6', // 蓝绿
  '#F97316', // 橙色
];

function buildPieSlices(
  items: Array<{ category_name?: string | null; amount_cents: number }>,
  palette: string[],
): PieSlice[] {
  const map = new Map<string, number>();
  for (const item of items) {
    const name = item.category_name?.trim() || '未分类';
    map.set(name, (map.get(name) ?? 0) + item.amount_cents);
  }
  return Array.from(map.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([name, cents], idx) => ({
      name,
      cents,
      color: palette[idx % palette.length],
    }));
}
import type {
  LedgerAccount,
  LedgerCategory,
  LedgerTransaction,
  MonthlySummary,
  TransactionType,
  TrendGranularity,
  TrendPoint,
} from '../types';

function currentMonth(): string {
  return new Date().toISOString().slice(0, 7);
}

function buildMonthOptions(isEn: boolean): Array<{ value: string; label: string }> {
  const now = new Date();
  const options: Array<{ value: string; label: string }> = [];
  for (let i = 0; i < 12; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const val = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = isEn ? val : `${d.getFullYear()}年${d.getMonth() + 1}月`;
    options.push({ value: val, label });
  }
  return options;
}

const Ledger = () => {
  const { locale } = useI18n();
  const en = locale === 'en';

  const [month, setMonth] = useState(currentMonth);
  const [granularity, setGranularity] = useState<TrendGranularity>('week');
  const [accounts, setAccounts] = useState<LedgerAccount[]>([]);
  const [categories, setCategories] = useState<LedgerCategory[]>([]);
  const [transactions, setTransactions] = useState<LedgerTransaction[]>([]);
  const [summary, setSummary] = useState<MonthlySummary | null>(null);
  const [trend, setTrend] = useState<TrendPoint[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Quick-record form state
  const [showForm, setShowForm] = useState(false);
  const [txType, setTxType] = useState<TransactionType>('expense');
  const [amountYuan, setAmountYuan] = useState('');
  const [accountId, setAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [merchant, setMerchant] = useState('');
  const [note, setNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Custom account form
  const [newAcctName, setNewAcctName] = useState('');
  const [newAcctBalance, setNewAcctBalance] = useState('');

  // Custom category form
  const [catTab, setCatTab] = useState<TransactionType>('expense');
  const [newCatName, setNewCatName] = useState('');

  // Budget, templates, AI report, calendar modal, sub-tab switcher
  const [activeTab, setActiveTab] = useState<LedgerViewTab>('bills');
  const [budget, setBudget] = useState<BudgetConfig>(() => getBudgetConfig());
  const [templates, setTemplates] = useState<LedgerTemplate[]>(() => listTemplates());
  const [showReport, setShowReport] = useState(false);
  const [showCalendar, setShowCalendar] = useState(false);

  useBackHandler(showForm, () => setShowForm(false));

  const switchLedgerTab = (next: LedgerViewTab) => {
    if (next === activeTab) return;
    hapticLight();
    setActiveTab(next);
  };

  const ledgerSwipe = useHorizontalSwipe({
    disabled: showReport || showCalendar,
    onSwipeLeft: () => {
      const idx = LEDGER_TABS.indexOf(activeTab);
      if (idx < LEDGER_TABS.length - 1) {
        switchLedgerTab(LEDGER_TABS[idx + 1]);
      } else {
        window.dispatchEvent(new Event('gonote:ledger-swipe-next'));
      }
    },
    onSwipeRight: () => {
      const idx = LEDGER_TABS.indexOf(activeTab);
      if (idx > 0) {
        switchLedgerTab(LEDGER_TABS[idx - 1]);
      }
    },
  });

  const importInputRef = useRef<HTMLInputElement>(null);
  const monthOptions = useMemo(() => buildMonthOptions(en), [en]);

  const expenseSlices = useMemo(
    () => buildPieSlices(transactions.filter((t) => t.tx_type === 'expense'), EXPENSE_PIE_PALETTE),
    [transactions],
  );
  const incomeSlices = useMemo(
    () => buildPieSlices(transactions.filter((t) => t.tx_type === 'income'), INCOME_PIE_PALETTE),
    [transactions],
  );

  const loadLedger = useCallback(async () => {
    setIsLoading(true);
    try {
      const [accts, cats, txs, sum, trendData] = await Promise.all([
        localLedgerService.getAccounts(),
        localLedgerService.getCategories(),
        localLedgerService.listTransactions({ month, limit: 200 }),
        localLedgerService.getMonthlySummary(month),
        localLedgerService.getTrendStats(granularity),
      ]);
      setAccounts(accts);
      setCategories(cats);
      setTransactions(txs);
      setSummary(sum);
      setTrend(trendData);
      if ((!accountId || !accts.some((a) => a.id === accountId)) && accts.length > 0) {
        setAccountId(accts[0].id);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : en ? 'Failed to load ledger' : '加载账单失败');
    } finally {
      setIsLoading(false);
    }
  }, [month, granularity, accountId, en]);

  useEffect(() => {
    void loadLedger();
    const onExternalUpdate = () => void loadLedger();
    window.addEventListener('gonote:ledger-updated', onExternalUpdate);
    return () => window.removeEventListener('gonote:ledger-updated', onExternalUpdate);
  }, [loadLedger]);

  // Apply due monthly recurring bills once automatically
  useEffect(() => {
    const due = getDueRecurringTemplates();
    if (due.length === 0) return;
    const nowMonth = currentMonth();
    void (async () => {
      try {
        const applied = await localLedgerService.importTransactions(
          due.map((tpl) => ({
            tx_type: tpl.txType,
            amount_cents: tpl.amountCents,
            category_name: tpl.categoryName,
            account_name: tpl.accountName,
            merchant: tpl.name,
            note: tpl.note || '定期自动入账',
            occurred_at: new Date().toISOString(),
          })),
        );
        for (const tpl of due) {
          markRecurringTemplateApplied(tpl.id, nowMonth);
        }
        setTemplates(listTemplates());
        if (applied > 0) {
          toast.success(`已自动入账 ${applied} 笔本月定期账单`);
          await loadLedger();
        }
      } catch {
        // ignore recurring sync errors
      }
    })();
  }, [loadLedger]);

  const handleApplyTemplate = async (tpl: LedgerTemplate) => {
    try {
      await localLedgerService.importTransactions([
        {
          tx_type: tpl.txType,
          amount_cents: tpl.amountCents,
          category_name: tpl.categoryName,
          account_name: tpl.accountName,
          merchant: tpl.name,
          note: tpl.note || tpl.name,
          occurred_at: new Date().toISOString(),
        },
      ]);
      hapticSuccess();
      toast.success(`已速记：${tpl.name} ¥${formatCents(tpl.amountCents)}`);
      await loadLedger();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '速记失败');
    }
  };

  const filteredCategories = categories.filter((c) => c.tx_type === txType);
  const managedCategories = categories.filter((c) => c.tx_type === catTab);
  const totalBalanceCents = accounts.reduce((acc, a) => acc + a.balance_cents, 0);
  const maxTrendCents = Math.max(
    100,
    ...trend.flatMap((p) => [p.income_cents, p.expense_cents]),
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = Number.parseFloat(amountYuan);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      toast.error(en ? 'Amount must be greater than 0' : '请输入大于 0 的金额');
      return;
    }
    if (!accountId) {
      toast.error(en ? 'Please select an account' : '请选择账户');
      return;
    }

    setIsSubmitting(true);
    try {
      await localLedgerService.createTransaction({
        account_id: accountId,
        category_id: categoryId || filteredCategories[0]?.id,
        tx_type: txType,
        amount_cents: Math.round(parsed * 100),
        merchant: merchant.trim() || undefined,
        note: note.trim() || undefined,
      });
      toast.success(en ? 'Saved' : '记账成功');
      setAmountYuan('');
      setMerchant('');
      setNote('');
      setShowForm(false);
      hapticSuccess();
      await loadLedger();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : en ? 'Failed to save' : '记账失败');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    const targetTx = transactions.find((item) => item.id === id);
    try {
      await localLedgerService.deleteTransaction(id);
      await loadLedger();
      if (targetTx) {
        toast(
          (tObj) => (
            <div className="flex items-center gap-3 text-xs">
              <span>{en ? 'Deleted & balance restored' : '已删除该账单'}</span>
              <button
                type="button"
                onClick={async () => {
                  toast.dismiss(tObj.id);
                  try {
                    await localLedgerService.createTransaction({
                      account_id: targetTx.account_id,
                      category_id: targetTx.category_id ?? undefined,
                      tx_type: targetTx.tx_type,
                      amount_cents: targetTx.amount_cents,
                      merchant: targetTx.merchant ?? undefined,
                      note: targetTx.note ?? undefined,
                      occurred_at: targetTx.occurred_at,
                    });
                    hapticSuccess();
                    await loadLedger();
                    toast.success(en ? 'Restored' : '已撤销删除');
                  } catch {
                    toast.error(en ? 'Undo failed' : '撤销失败');
                  }
                }}
                className="rounded-full bg-primary px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
              >
                {en ? 'Undo' : '撤销'}
              </button>
            </div>
          ),
          { duration: 4200 },
        );
      } else {
        toast.success(en ? 'Deleted & balance restored' : '已删除并回滚账户余额');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : en ? 'Delete failed' : '删除失败');
    }
  };

  const handleAddAccount = async () => {
    const name = newAcctName.trim();
    if (!name) return;
    const initYuan = Number.parseFloat(newAcctBalance || '0');
    try {
      await localLedgerService.createAccount({
        name,
        balance_cents: Number.isFinite(initYuan) ? Math.round(initYuan * 100) : 0,
      });
      setNewAcctName('');
      setNewAcctBalance('');
      toast.success(en ? 'Account added' : '账户已添加');
      await loadLedger();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : en ? 'Failed to add account' : '添加失败');
    }
  };

  const handleDeleteAccount = async (id: string) => {
    try {
      await localLedgerService.deleteAccount(id);
      toast.success(en ? 'Account deleted' : '账户已删除');
      await loadLedger();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : en ? 'Delete failed' : '删除失败');
    }
  };

  const handleAddCategory = async () => {
    const name = newCatName.trim();
    if (!name) return;
    try {
      await localLedgerService.createCategory({ name, tx_type: catTab });
      setNewCatName('');
      toast.success(en ? 'Category added' : '分类已添加');
      await loadLedger();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : en ? 'Failed to add category' : '添加失败');
    }
  };

  const handleDeleteCategory = async (id: string) => {
    try {
      await localLedgerService.deleteCategory(id);
      toast.success(en ? 'Category deleted' : '分类已删除');
      await loadLedger();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : en ? 'Delete failed' : '删除失败');
    }
  };

  const handleExportSelect = (format: string) => {
    if (!format || transactions.length === 0) return;
    if (format === 'csv') {
      const csv = transactionsToCSV(transactions);
      triggerBrowserDownload(`gonote-ledger-${month}.csv`, csv, 'text/csv;charset=utf-8;');
      toast.success(en ? 'CSV exported' : '已导出 CSV 账单');
    } else if (format === 'json') {
      const json = transactionsToJSON(transactions, summary ?? undefined);
      triggerBrowserDownload(`gonote-ledger-${month}.json`, json, 'application/json;charset=utf-8;');
      toast.success(en ? 'JSON exported' : '已导出 JSON 数据包');
    }
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const items = isSpreadsheetFilename(file.name)
        ? await parseImportedBillsAsync(file.name, await file.arrayBuffer())
        : await parseImportedBillsAsync(file.name, await file.text());
      if (items.length === 0) {
        toast.error(en ? 'No valid bills found in file' : '未在文件中识别到有效账单记录');
        return;
      }
      const count = await localLedgerService.importTransactions(items);
      toast.success(en ? `Imported ${count} bills` : `成功导入 ${count} 条账单`);
      await loadLedger();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : en ? 'Import failed' : '导入失败');
    }
  };

  const activeTabIdx = LEDGER_TABS.indexOf(activeTab);

  return (
    <div {...ledgerSwipe} className="flex-1 overflow-y-auto">
      <div className="p-3 sm:p-5 max-w-5xl mx-auto space-y-3.5 pb-10">
        <input
          ref={importInputRef}
          type="file"
          accept=".csv,.json,.txt,.xlsx,.xls,text/csv,text/comma-separated-values,application/json,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,*/*"
          className="hidden"
          onChange={(e) => void handleImportFile(e)}
        />

        {/* Compact Liquid Glass 3-Segment Sliding Switcher (Supports Tap & Swipe) */}
        <div className="liquid-glass-panel relative grid grid-cols-3 rounded-full p-1 text-xs font-semibold">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(33.333%-3px)] rounded-full bg-primary shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.34,1.35,0.64,1)]"
            style={{ transform: `translateX(${activeTabIdx * 100}%)` }}
          />
          {([
            { id: 'bills', label: en ? 'Bills' : '明细' },
            { id: 'stats', label: en ? 'Stats' : '统计' },
            { id: 'manage', label: en ? 'Manage' : '管理' },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => switchLedgerTab(tab.id)}
              className={`relative z-10 rounded-full py-1.5 text-center transition-colors cursor-pointer ${
                activeTab === tab.id ? 'text-white' : 'text-gray-600 dark:text-gray-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* ===================== TAB 1: BILLS (Clean Default View) ===================== */}
        {activeTab === 'bills' && (
          <div className="space-y-3.5 page-route-enter">
            {/* Clean Nimbus Monthly Balance Card */}
            <div className="nimbus-hero-card relative overflow-hidden rounded-[26px] p-4 sm:p-5 text-white space-y-3">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[linear-gradient(125deg,rgba(255,255,255,0.28)_0%,rgba(255,255,255,0.06)_36%,transparent_55%)]"
              />
              <svg
                aria-hidden="true"
                viewBox="0 0 400 80"
                preserveAspectRatio="none"
                className="pointer-events-none absolute bottom-0 left-0 w-full h-16 opacity-25"
              >
                <path
                  d="M0,36 C70,12 130,58 210,32 C285,8 340,48 400,26 L400,80 L0,80 Z"
                  fill="#ffffff"
                />
              </svg>
              <div className="relative z-10 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <SelectMenu
                    ariaLabel={en ? 'Select month' : '选择月份'}
                    compact
                    value={month}
                    onChange={setMonth}
                    options={monthOptions}
                    triggerClassName="!bg-white/18 hover:!bg-white/28 !border-white/35 !text-white !shadow-sm"
                  />
                  <span className="text-[11px] font-medium text-white/90">
                    {summary?.tx_count ?? 0} {en ? 'txs' : '笔'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    hapticLight();
                    setShowForm((v) => !v);
                  }}
                  className="tactile-btn inline-flex items-center gap-1 rounded-full !text-indigo-700 dark:!text-white px-4 py-1.5 text-xs sm:text-sm font-semibold cursor-pointer shrink-0"
                >
                  <span className="material-symbols-outlined text-[17px]">
                    {showForm ? 'close' : 'add'}
                  </span>
                  <span>{showForm ? (en ? 'Close' : '收起') : (en ? 'Record' : '记一笔')}</span>
                </button>
              </div>

              <div className="relative z-10">
                <div className="text-[11px] font-medium text-white/80">{en ? 'Monthly Balance' : '本月结余'}</div>
                <div className="text-2xl sm:text-3xl font-bold tracking-tight drop-shadow-xs">
                  ¥{formatCents(summary?.net_cents ?? 0)}
                </div>
              </div>

              <div className="relative z-10 grid grid-cols-2 gap-3 pt-2 border-t border-white/25 text-xs">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-white/80">{en ? 'Expense' : '支出'}</span>
                  <span className="font-semibold text-sm">
                    ¥{formatCents(summary?.total_expense_cents ?? 0)}
                  </span>
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-white/80">{en ? 'Income' : '收入'}</span>
                  <span className="font-semibold text-sm">
                    ¥{formatCents(summary?.total_income_cents ?? 0)}
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Record Drawer */}
            {showForm && (
              <form
                onSubmit={handleSubmit}
                className="liquid-glass-panel liquid-spring-in rounded-3xl p-4 sm:p-5 space-y-4"
              >
                <div className="flex gap-2">
                  {(['expense', 'income'] as const).map((kind) => (
                    <button
                      key={kind}
                      type="button"
                      onClick={() => {
                        setTxType(kind);
                        setCategoryId('');
                      }}
                      className={`flex-1 rounded-full py-2 text-sm font-medium transition-colors cursor-pointer ${
                        txType === kind
                          ? 'bg-primary text-white shadow-sm'
                          : 'bg-black/[0.05] dark:bg-white/10 text-gray-600 dark:text-gray-300'
                      }`}
                    >
                      {kind === 'expense' ? (en ? 'Expense' : '支出') : (en ? 'Income' : '收入')}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">
                      {en ? 'Amount' : '金额（元）'}
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      placeholder="0.00"
                      value={amountYuan}
                      onChange={(e) => setAmountYuan(e.target.value)}
                      className="tactile-input w-full rounded-2xl px-3 py-2.5 text-sm text-gray-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <div className="block text-xs text-gray-500 mb-1">{en ? 'Account' : '账户'}</div>
                    <SelectMenu
                      ariaLabel={en ? 'Select account' : '选择账户'}
                      value={accountId}
                      onChange={setAccountId}
                      options={accounts.map((a) => ({
                        value: a.id,
                        label: `${a.name} (¥${formatCents(a.balance_cents)})`,
                      }))}
                    />
                  </div>

                  <div>
                    <div className="block text-xs text-gray-500 mb-1">{en ? 'Category' : '分类'}</div>
                    <SelectMenu
                      ariaLabel={en ? 'Select category' : '选择分类'}
                      value={categoryId || filteredCategories[0]?.id || ''}
                      onChange={setCategoryId}
                      options={filteredCategories.map((c) => ({
                        value: c.id,
                        label: c.name,
                      }))}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    placeholder={en ? 'Merchant / Summary' : '商户 / 摘要（如：瑞幸咖啡）'}
                    value={merchant}
                    onChange={(e) => setMerchant(e.target.value)}
                    className="tactile-input rounded-2xl px-3 py-2 text-sm text-gray-900 dark:text-white"
                  />
                  <input
                    type="text"
                    placeholder={en ? 'Note (optional)' : '备注（可选）'}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="tactile-input rounded-2xl px-3 py-2 text-sm text-gray-900 dark:text-white"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="tactile-btn-primary rounded-full px-5 py-2 text-sm font-semibold text-white disabled:opacity-50 cursor-pointer"
                  >
                    {isSubmitting ? (en ? 'Saving...' : '保存中...') : (en ? 'Save' : '保存账单')}
                  </button>
                </div>
              </form>
            )}

            {/* Quick Templates Chips */}
            <QuickTemplatesPanel
              templates={templates}
              onTemplatesChange={setTemplates}
              onApplyTemplate={handleApplyTemplate}
            />

            {/* Swipeable Transactions List */}
            <div className="liquid-glass-panel rounded-3xl overflow-hidden">
              <div className="px-4 py-3 border-b border-black/8 dark:border-white/10 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
                  {en ? 'Transactions' : '账单明细'}
                </h2>
                <span className="text-[11px] text-gray-400">
                  {transactions.length} {en ? 'items · swipe left to delete' : '条 · 左滑可删'}
                </span>
              </div>

              {isLoading ? (
                <div className="p-8 text-center text-sm text-gray-500">
                  {en ? 'Loading...' : '加载中...'}
                </div>
              ) : transactions.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <span className="material-symbols-outlined text-[40px] text-gray-300 dark:text-gray-600">
                    receipt_long
                  </span>
                  <p className="text-sm text-gray-500">
                    {en ? 'No transactions this month.' : '本月暂无账单，点击上方「记一笔」开始记录。'}
                  </p>
                </div>
              ) : (
                <ul className="p-2 space-y-1.5">
                  {transactions.map((tx) => (
                    <li key={tx.id}>
                      <SwipeableRow onDelete={() => void handleDelete(tx.id)} deleteLabel={en ? 'Delete' : '删除'}>
                        <div className="bg-[#f8f9ff] dark:bg-[#201a47] px-3.5 py-3 flex items-center justify-between gap-3 rounded-2xl transition-colors">
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white text-xs font-bold"
                              style={{ backgroundColor: tx.category_color || '#8B7BFF' }}
                            >
                              <span className="material-symbols-outlined text-[18px]">
                                {tx.category_icon || (tx.tx_type === 'income' ? 'trending_up' : 'payments')}
                              </span>
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-medium text-gray-900 dark:text-white truncate">
                                  {tx.merchant || tx.category_name || (en ? 'Uncategorized' : '未分类')}
                                </span>
                                <span className="text-[11px] px-2 py-0.5 rounded-full bg-black/[0.05] dark:bg-white/10 text-gray-600 dark:text-gray-300 shrink-0">
                                  {tx.category_name || (en ? 'Uncategorized' : '未分类')}
                                </span>
                              </div>
                              <div className="text-xs text-gray-400 mt-0.5 truncate">
                                {tx.account_name} · {tx.occurred_at.slice(0, 16).replace('T', ' ')}
                                {tx.note ? ` · ${tx.note}` : ''}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className={`text-sm font-semibold font-mono ${
                                tx.tx_type === 'income' ? 'text-cyan-500' : 'text-rose-500'
                              }`}
                            >
                              {tx.tx_type === 'income' ? '+' : '-'}¥{formatCents(tx.amount_cents)}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleDelete(tx.id)}
                              aria-label={en ? 'Delete transaction' : '删除账单'}
                              className="hidden sm:flex h-7 w-7 items-center justify-center rounded-lg text-gray-400 hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-900/20 cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[16px]">delete</span>
                            </button>
                          </div>
                        </div>
                      </SwipeableRow>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {/* ===================== TAB 2: STATS (Charts, Calendar & AI Review) ===================== */}
        {activeTab === 'stats' && (
          <div className="space-y-3.5 page-route-enter">
            {/* Quick Visual Insights Row */}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  hapticLight();
                  setShowCalendar(true);
                }}
                className="tactile-card tactile-card-interactive flex items-center gap-2.5 rounded-2xl p-3.5 text-left cursor-pointer"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-300">
                  <span className="material-symbols-outlined text-[20px]">calendar_month</span>
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-bold text-gray-900 dark:text-white truncate">手账日历</div>
                  <div className="text-[10px] text-gray-500 dark:text-gray-400 truncate">按天查看消费热力</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  hapticLight();
                  setShowReport(true);
                }}
                className="tactile-card tactile-card-interactive flex items-center gap-2.5 rounded-2xl p-3.5 text-left cursor-pointer"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
                  <span className="material-symbols-outlined text-[20px]">auto_awesome</span>
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-bold text-gray-900 dark:text-white truncate">AI 月度复盘</div>
                  <div className="text-[10px] text-gray-500 dark:text-gray-400 truncate">智能总结消费洞察</div>
                </div>
              </button>
            </div>

            {/* Trend Chart */}
            <CollapsibleSection
              title={en ? 'Income & Expense Trend' : '收支趋势图表'}
              subtitle={en ? 'Visualize past week, months, or years' : '按周 / 月 / 年对比收支走势'}
              icon="bar_chart"
              defaultOpen={true}
              rightSlot={
                <div className="inline-flex rounded-xl bg-purple-100/70 dark:bg-[#241E4E]/80 border border-purple-200/50 dark:border-white/10 p-0.5 text-xs">
                  {([
                    { id: 'week', label: en ? 'Week' : '周' },
                    { id: 'month', label: en ? 'Month' : '月' },
                    { id: 'year', label: en ? 'Year' : '年' },
                  ] as const).map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setGranularity(g.id)}
                      className={`rounded-lg px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                        granularity === g.id
                          ? 'bg-primary text-white shadow-sm'
                          : 'text-gray-600 dark:text-gray-300'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              }
            >
              <div className="space-y-3">
                <div className="flex items-center justify-end gap-4 text-xs text-gray-500 dark:text-gray-400">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-cyan-400" />
                    {en ? 'Income' : '收入'}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-red-500" />
                    {en ? 'Expense' : '支出'}
                  </span>
                </div>

                <div className="grid grid-flow-col auto-cols-fr gap-2 items-end h-40 pt-4">
                  {trend.map((pt) => {
                    const incPct = Math.round((pt.income_cents / maxTrendCents) * 100);
                    const expPct = Math.round((pt.expense_cents / maxTrendCents) * 100);
                    return (
                      <div key={pt.label} className="flex flex-col items-center gap-1.5 h-full justify-end">
                        <div className="flex items-end gap-1 h-28 w-full justify-center">
                          <div
                            title={`${pt.label} ${en ? 'Income' : '收入'}: ¥${formatCents(pt.income_cents)}`}
                            className="w-2.5 sm:w-3.5 rounded-t-md bg-gradient-to-t from-cyan-500 to-sky-300 transition-all duration-300"
                            style={{ height: `${pt.income_cents > 0 ? Math.max(incPct, 6) : 2}%` }}
                          />
                          <div
                            title={`${pt.label} ${en ? 'Expense' : '支出'}: ¥${formatCents(pt.expense_cents)}`}
                            className="w-2.5 sm:w-3.5 rounded-t-md bg-gradient-to-t from-red-600 to-red-400 transition-all duration-300"
                            style={{ height: `${pt.expense_cents > 0 ? Math.max(expPct, 6) : 2}%` }}
                          />
                        </div>
                        <span className="text-[10px] text-gray-500 dark:text-gray-400 truncate max-w-full">
                          {pt.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </CollapsibleSection>

            {/* Category Pie Charts */}
            <CollapsibleSection
              title={en ? 'Category Breakdown (Pie)' : '收支分类扇形图'}
              subtitle={en ? 'Where expenses go and where income comes from' : '本月支出分类去处与收入来源'}
              icon="pie_chart"
              defaultOpen={true}
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <CategoryPieChart
                  title={en ? 'Expense Destinations' : '支出分类去处'}
                  emptyText={en ? 'No expenses this month' : '本月暂无支出记录'}
                  totalLabel={en ? 'Total' : '共支出'}
                  slices={expenseSlices}
                  formatCents={formatCents}
                />
                <CategoryPieChart
                  title={en ? 'Income Sources' : '收入分类来源'}
                  emptyText={en ? 'No income this month' : '本月暂无收入记录'}
                  totalLabel={en ? 'Total' : '共收入'}
                  slices={incomeSlices}
                  formatCents={formatCents}
                />
              </div>
            </CollapsibleSection>

            {/* Category Breakdown Bars */}
            {summary && summary.by_category.length > 0 && (
              <CollapsibleSection
                title={en ? 'Expense Breakdown' : '支出分类占比'}
                subtitle={en ? `${summary.by_category.length} categories` : `共 ${summary.by_category.length} 个消费类目`}
                badge={`Top: ${summary.by_category[0].category_name} ${summary.by_category[0].percentage}%`}
                icon="donut_large"
                defaultOpen={false}
              >
                <div className="space-y-3">
                  {summary.by_category.map((item) => (
                    <div key={item.category_name} className="space-y-1.5">
                      <div className="flex justify-between text-xs text-gray-600 dark:text-gray-300">
                        <span className="font-medium">
                          {item.category_name}（{item.tx_count} {en ? 'txs' : '笔'}）
                        </span>
                        <span>
                          ¥{formatCents(item.total_cents)} · {item.percentage}%
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-gray-100 dark:bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-primary transition-all"
                          style={{
                            width: `${Math.min(item.percentage, 100)}%`,
                            backgroundColor: item.category_color || undefined,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </CollapsibleSection>
            )}
          </div>
        )}

        {/* ===================== TAB 3: MANAGE (Budget, Accounts, Categories, Import/Export) ===================== */}
        {activeTab === 'manage' && (
          <div className="space-y-3.5 page-route-enter">
            {/* Monthly Budget & Category Warnings */}
            <BudgetPanel
              summary={summary}
              budget={budget}
              onBudgetChange={setBudget}
              expenseCategories={categories.filter((c) => c.tx_type === 'expense').map((c) => c.name)}
            />

            {/* Bill Import / Export */}
            <div className="liquid-glass-panel rounded-3xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-gray-900 dark:text-white">账单导入与导出</div>
                <div className="text-[11px] text-gray-500 dark:text-gray-400">支持微信/支付宝 Excel、CSV、JSON</div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => importInputRef.current?.click()}
                  className="tactile-btn inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-semibold text-gray-800 dark:text-gray-100 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[15px]">upload_file</span>
                  <span>{en ? 'Import' : '导入账单'}</span>
                </button>
                <SelectMenu
                  ariaLabel={en ? 'Export bills' : '导出账单'}
                  compact
                  align="right"
                  value=""
                  placeholder={en ? 'Export' : '导出'}
                  disabled={transactions.length === 0}
                  onChange={handleExportSelect}
                  options={[
                    { value: 'csv', label: en ? 'Export CSV (Excel)' : '导出 CSV (Excel)' },
                    { value: 'json', label: en ? 'Export JSON Backup' : '导出 JSON 备份' },
                  ]}
                />
              </div>
            </div>

            {/* Accounts & Assets */}
            <CollapsibleSection
              title={en ? 'Accounts & Assets' : '账户资产'}
              subtitle={en ? 'Add or remove custom accounts' : '支持自定义新增或删除账户'}
              badge={`${en ? 'Net' : '净资产'} ¥${formatCents(totalBalanceCents)}`}
              icon="account_balance_wallet"
              defaultOpen={true}
            >
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {accounts.map((acct) => (
                    <div
                      key={acct.id}
                      className="flex items-center justify-between rounded-xl bg-black/[0.03] dark:bg-white/[0.05] px-3.5 py-2.5"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: acct.color || '#8B7BFF' }}
                        />
                        <span className="text-sm font-medium text-gray-800 dark:text-gray-200 truncate">
                          {acct.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-sm font-semibold text-gray-900 dark:text-white">
                          ¥{formatCents(acct.balance_cents)}
                        </span>
                        {accounts.length > 1 && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteAccount(acct.id)}
                            title={en ? 'Delete account' : '删除账户'}
                            className="text-gray-400 hover:text-rose-500 cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[15px]">close</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2 pt-2 border-t border-black/8 dark:border-white/10">
                  <input
                    type="text"
                    value={newAcctName}
                    onChange={(e) => setNewAcctName(e.target.value)}
                    placeholder={en ? 'New account name' : '新增账户名称（如：招商银行）'}
                    className="tactile-input flex-1 min-w-[140px] rounded-xl px-3 py-2 text-xs text-gray-900 dark:text-white"
                  />
                  <input
                    type="number"
                    step="0.01"
                    value={newAcctBalance}
                    onChange={(e) => setNewAcctBalance(e.target.value)}
                    placeholder={en ? 'Initial balance' : '初始余额（元）'}
                    className="tactile-input w-28 rounded-xl px-3 py-2 text-xs text-gray-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => void handleAddAccount()}
                    className="tactile-btn-primary rounded-xl px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
                  >
                    {en ? '+ Add' : '+ 新增账户'}
                  </button>
                </div>
              </div>
            </CollapsibleSection>

            {/* Category Management */}
            <CollapsibleSection
              title={en ? 'Custom Categories' : '收支分类管理'}
              subtitle={en ? 'Customize expense and income categories' : '自由添加或删除支出与收入分类'}
              badge={`${categories.length}`}
              icon="category"
              defaultOpen={false}
            >
              <div className="space-y-3">
                <div className="flex gap-2">
                  {(['expense', 'income'] as const).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setCatTab(k)}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
                        catTab === k
                          ? 'bg-primary text-white'
                          : 'bg-black/[0.05] dark:bg-white/10 text-gray-600 dark:text-gray-300'
                      }`}
                    >
                      {k === 'expense' ? (en ? 'Expense' : '支出分类') : (en ? 'Income' : '收入分类')}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2">
                  {managedCategories.map((c) => (
                    <span
                      key={c.id}
                      className="inline-flex items-center gap-1.5 rounded-full border border-black/10 dark:border-white/15 bg-black/[0.03] dark:bg-white/[0.05] px-3 py-1 text-xs text-gray-800 dark:text-gray-200"
                    >
                      <span>{c.name}</span>
                      <button
                        type="button"
                        onClick={() => void handleDeleteCategory(c.id)}
                        aria-label={en ? 'Delete category' : '删除分类'}
                        className="text-gray-400 hover:text-rose-500 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[14px]">close</span>
                      </button>
                    </span>
                  ))}
                </div>

                <div className="flex gap-2 pt-2 border-t border-black/8 dark:border-white/10">
                  <input
                    type="text"
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder={en ? 'New category name' : '新增分类名称'}
                    className="tactile-input flex-1 rounded-xl px-3 py-2 text-xs text-gray-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => void handleAddCategory()}
                    className="tactile-btn-primary rounded-xl px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
                  >
                    {en ? '+ Add' : '+ 新增分类'}
                  </button>
                </div>
              </div>
            </CollapsibleSection>
          </div>
        )}
      </div>

      <AiReportModal open={showReport} month={month} onClose={() => setShowReport(false)} />
      <CalendarJournalModal open={showCalendar} onClose={() => setShowCalendar(false)} />
    </div>
  );
};

export default Ledger;
