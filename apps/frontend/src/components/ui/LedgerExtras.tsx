import React, { useState } from 'react';
import toast from 'react-hot-toast';
import {
  computeBudgetProgress,
  saveBudgetConfig,
  type BudgetConfig,
} from '../../lib/budget';
import {
  addTemplate,
  removeTemplate,
  type LedgerTemplate,
} from '../../lib/templates';
import { formatCents } from '../../lib/export';
import { hapticLight, hapticSuccess } from '../../lib/haptics';
import type { MonthlySummary, TransactionType } from '../../types';
import CollapsibleSection from '../CollapsibleSection';
import { SelectMenu } from './SelectMenu';

interface BudgetPanelProps {
  summary: MonthlySummary | null;
  budget: BudgetConfig;
  onBudgetChange: (next: BudgetConfig) => void;
  expenseCategories: string[];
}

export const BudgetPanel: React.FC<BudgetPanelProps> = ({
  summary,
  budget,
  onBudgetChange,
  expenseCategories,
}) => {
  const [totalInput, setTotalInput] = useState(() =>
    budget.monthlyLimitCents > 0 ? String(budget.monthlyLimitCents / 100) : '',
  );
  const [catName, setCatName] = useState(expenseCategories[0] || '餐饮');
  const [catLimitInput, setCatLimitInput] = useState('');

  const spentTotal = summary?.total_expense_cents ?? 0;
  const totalProgress = computeBudgetProgress(spentTotal, budget.monthlyLimitCents);

  const spentByCategory = new Map<string, number>();
  for (const item of summary?.by_category || []) {
    spentByCategory.set(item.category_name, item.total_cents);
  }

  const handleSaveTotal = () => {
    const yuan = Number.parseFloat(totalInput || '0');
    const cents = Number.isFinite(yuan) && yuan > 0 ? Math.round(yuan * 100) : 0;
    const next: BudgetConfig = { ...budget, monthlyLimitCents: cents };
    saveBudgetConfig(next);
    onBudgetChange(next);
    hapticSuccess();
    if (cents <= 0) {
      toast.success('已清除月度总预算');
      return;
    }
    const prog = computeBudgetProgress(spentTotal, cents);
    if (prog.status === 'exceeded') {
      toast.error(`本月支出已超出总预算 ¥${formatCents(Math.abs(prog.remainingCents))}`);
    } else if (prog.status === 'warning') {
      toast(`注意：本月支出已用总预算的 ${Math.round(prog.ratio * 100)}%`);
    } else {
      toast.success(`已设置月度预算 ¥${formatCents(cents)}`);
    }
  };

  const handleSaveCategoryLimit = () => {
    const name = (catName || expenseCategories[0] || '').trim();
    const yuan = Number.parseFloat(catLimitInput || '0');
    if (!name || !Number.isFinite(yuan) || yuan <= 0) {
      toast.error('请选择分类并输入大于 0 的限额');
      return;
    }
    const limitCents = Math.round(yuan * 100);
    const next: BudgetConfig = {
      ...budget,
      categoryLimitsCents: {
        ...budget.categoryLimitsCents,
        [name]: limitCents,
      },
    };
    saveBudgetConfig(next);
    onBudgetChange(next);
    setCatLimitInput('');
    hapticSuccess();
    const spent = spentByCategory.get(name) ?? 0;
    const prog = computeBudgetProgress(spent, limitCents);
    if (prog.status === 'exceeded') {
      toast.error(`「${name}」已超支 ¥${formatCents(Math.abs(prog.remainingCents))}`);
    } else if (prog.status === 'warning') {
      toast(`「${name}」已用预算的 ${Math.round(prog.ratio * 100)}%`);
    } else {
      toast.success(`已设置「${name}」预算 ¥${yuan.toFixed(0)}`);
    }
  };

  const handleRemoveCategoryLimit = (name: string) => {
    const nextLimits = { ...budget.categoryLimitsCents };
    delete nextLimits[name];
    const next: BudgetConfig = { ...budget, categoryLimitsCents: nextLimits };
    saveBudgetConfig(next);
    onBudgetChange(next);
    hapticLight();
  };

  const statusBarClass = (status: string) =>
    status === 'exceeded'
      ? 'bg-rose-500'
      : status === 'warning'
        ? 'bg-amber-400'
        : 'bg-cyan-500';

  return (
    <CollapsibleSection
      title="月度预算与预警"
      subtitle={
        totalProgress.status === 'unset'
          ? '设定月度总预算或分类上限，超 80% 自动提醒'
          : totalProgress.remainingCents >= 0
            ? `已用 ${Math.round(totalProgress.ratio * 100)}% · 剩余 ¥${formatCents(totalProgress.remainingCents)}`
            : `已超支 ¥${formatCents(Math.abs(totalProgress.remainingCents))}`
      }
      icon="savings"
      defaultOpen={totalProgress.status === 'warning' || totalProgress.status === 'exceeded'}
    >
      <div className="space-y-3.5">
        {/* Overall Monthly Budget Progress */}
        {totalProgress.status !== 'unset' && (
          <div className="rounded-2xl bg-black/[0.03] dark:bg-white/[0.05] p-3 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-gray-800 dark:text-gray-100">本月总支出预算</span>
              <span
                className={`font-mono font-bold ${
                  totalProgress.status === 'exceeded'
                    ? 'text-rose-500'
                    : totalProgress.status === 'warning'
                      ? 'text-amber-500'
                      : 'text-cyan-600 dark:text-cyan-300'
                }`}
              >
                ¥{formatCents(spentTotal)} / ¥{formatCents(totalProgress.limitCents)}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-black/[0.08] dark:bg-white/10">
              <div
                className={`h-full rounded-full transition-all duration-500 ${statusBarClass(totalProgress.status)}`}
                style={{ width: `${totalProgress.percent}%` }}
              />
            </div>
          </div>
        )}

        {/* Set Total Budget */}
        <div className="flex items-center gap-2 min-w-0">
          <input
            type="number"
            min="0"
            step="100"
            value={totalInput}
            onChange={(e) => setTotalInput(e.target.value)}
            placeholder="本月总预算（元），如 3000"
            className="tactile-input min-w-0 flex-1 rounded-xl px-3 py-2 text-xs text-gray-900 dark:text-white"
          />
          <button
            type="button"
            onClick={handleSaveTotal}
            className="tactile-btn-primary shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            保存总预算
          </button>
        </div>

        {/* Category Budgets */}
        {Object.entries(budget.categoryLimitsCents).length > 0 && (
          <div className="space-y-2">
            {Object.entries(budget.categoryLimitsCents).map(([name, limitCents]) => {
              const spent = spentByCategory.get(name) ?? 0;
              const prog = computeBudgetProgress(spent, limitCents);
              return (
                <div key={name} className="space-y-1 rounded-xl bg-black/[0.025] dark:bg-white/[0.04] p-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-gray-800 dark:text-gray-200 truncate">{name}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`font-mono text-[11px] font-semibold ${
                          prog.status === 'exceeded'
                            ? 'text-rose-500'
                            : prog.status === 'warning'
                              ? 'text-amber-500'
                              : 'text-gray-500 dark:text-gray-300'
                        }`}
                      >
                        ¥{formatCents(spent)} / ¥{formatCents(limitCents)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveCategoryLimit(name)}
                        className="text-gray-400 hover:text-rose-500 cursor-pointer"
                        title="移除该分类预算"
                      >
                        <span className="material-symbols-outlined text-[14px]">close</span>
                      </button>
                    </div>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/[0.07] dark:bg-white/10">
                    <div
                      className={`h-full rounded-full transition-all ${statusBarClass(prog.status)}`}
                      style={{ width: `${prog.percent}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Add Category Budget (Responsive, zero overflow) */}
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2">
          <SelectMenu
            compact
            ariaLabel="选择支出分类"
            value={catName || expenseCategories[0] || ''}
            onChange={setCatName}
            options={
              expenseCategories.length > 0
                ? expenseCategories.map((c) => ({ value: c, label: c }))
                : [{ value: '餐饮', label: '餐饮' }]
            }
            className="min-w-0"
          />
          <input
            type="number"
            min="1"
            step="50"
            value={catLimitInput}
            onChange={(e) => setCatLimitInput(e.target.value)}
            placeholder="限额（元）"
            className="tactile-input min-w-0 w-full rounded-xl px-2.5 py-2 text-xs text-gray-900 dark:text-white"
          />
          <button
            type="button"
            onClick={handleSaveCategoryLimit}
            className="tactile-btn shrink-0 rounded-xl px-3 py-2 text-xs font-semibold text-gray-800 dark:text-gray-100 cursor-pointer"
          >
            添加
          </button>
        </div>
      </div>
    </CollapsibleSection>
  );
};

interface QuickTemplatesPanelProps {
  templates: LedgerTemplate[];
  onTemplatesChange: (next: LedgerTemplate[]) => void;
  onApplyTemplate: (tpl: LedgerTemplate) => Promise<void>;
}

export const QuickTemplatesPanel: React.FC<QuickTemplatesPanelProps> = ({
  templates,
  onTemplatesChange,
  onApplyTemplate,
}) => {
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [categoryName, setCategoryName] = useState('餐饮');
  const [txType, setTxType] = useState<TransactionType>('expense');
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurringDay, setRecurringDay] = useState('1');

  const handleCreate = () => {
    const yuan = Number.parseFloat(amount);
    if (!name.trim() || !Number.isFinite(yuan) || yuan <= 0) {
      toast.error('请填写模板名称和有效金额');
      return;
    }
    const created = addTemplate({
      name: name.trim(),
      txType,
      amountCents: Math.round(yuan * 100),
      categoryName: categoryName.trim() || (txType === 'income' ? '工资' : '餐饮'),
      note: name.trim(),
      isRecurring,
      recurringDay: isRecurring ? Math.min(28, Math.max(1, Number.parseInt(recurringDay, 10) || 1)) : undefined,
    });
    onTemplatesChange([...templates, created]);
    setName('');
    setAmount('');
    setIsRecurring(false);
    setShowAdd(false);
    hapticSuccess();
    toast.success(isRecurring ? '已添加每月定期账单' : '已添加快捷模板');
  };

  const handleRemove = (id: string) => {
    const next = removeTemplate(id);
    onTemplatesChange(next);
    hapticLight();
  };

  return (
    <div className="liquid-glass-panel rounded-2xl p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-gray-800 dark:text-gray-100">
          <span className="material-symbols-outlined text-primary text-[16px]">bolt</span>
          <span>一键记常用账 & 定期账单</span>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
        >
          {showAdd ? '收起' : '+ 自定义模板'}
        </button>
      </div>

      {/* Horizontal Chips */}
      <div className="flex items-center gap-2 overflow-x-auto pb-0.5 scrollbar-hide">
        {templates.map((tpl) => (
          <div
            key={tpl.id}
            className="tactile-btn inline-flex shrink-0 items-center gap-1 rounded-full pl-3 pr-1.5 py-1 text-xs"
          >
            <button
              type="button"
              onClick={() => void onApplyTemplate(tpl)}
              className="inline-flex items-center gap-1 font-medium text-gray-800 dark:text-gray-100 cursor-pointer"
            >
              {tpl.isRecurring && (
                <span className="material-symbols-outlined text-[13px] text-primary" title={`每月${tpl.recurringDay}日自动入账`}>
                  autorenew
                </span>
              )}
              <span>{tpl.name}</span>
              <span className={`font-mono text-[11px] ${tpl.txType === 'income' ? 'text-cyan-600 dark:text-cyan-300' : 'text-rose-500'}`}>
                {tpl.txType === 'income' ? '+' : '-'}¥{(tpl.amountCents / 100).toFixed(0)}
              </span>
            </button>
            <button
              type="button"
              onClick={() => handleRemove(tpl.id)}
              aria-label="删除模板"
              className="rounded-full p-0.5 text-gray-400 hover:text-rose-500 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[13px]">close</span>
            </button>
          </div>
        ))}
      </div>

      {showAdd && (
        <div className="rounded-2xl bg-black/[0.03] dark:bg-white/[0.05] p-3 space-y-2.5 liquid-spring-in">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="名称，如 房租"
              className="tactile-input rounded-xl px-2.5 py-1.5 text-xs text-gray-900 dark:text-white"
            />
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="金额（元）"
              className="tactile-input rounded-xl px-2.5 py-1.5 text-xs text-gray-900 dark:text-white"
            />
            <input
              type="text"
              value={categoryName}
              onChange={(e) => setCategoryName(e.target.value)}
              placeholder="分类名"
              className="tactile-input rounded-xl px-2.5 py-1.5 text-xs text-gray-900 dark:text-white"
            />
            <select
              value={txType}
              onChange={(e) => setTxType(e.target.value as TransactionType)}
              className="tactile-input rounded-xl px-2.5 py-1.5 text-xs text-gray-900 dark:text-white"
            >
              <option value="expense">支出</option>
              <option value="income">收入</option>
            </select>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <label className="inline-flex items-center gap-1.5 text-gray-700 dark:text-gray-200 cursor-pointer">
              <input
                type="checkbox"
                checked={isRecurring}
                onChange={(e) => setIsRecurring(e.target.checked)}
                className="rounded accent-primary"
              />
              <span>每月定期自动入账</span>
              {isRecurring && (
                <span className="inline-flex items-center gap-1">
                  <span>· 每月</span>
                  <input
                    type="number"
                    min="1"
                    max="28"
                    value={recurringDay}
                    onChange={(e) => setRecurringDay(e.target.value)}
                    className="w-12 rounded-lg border border-black/15 dark:border-white/20 bg-white/80 dark:bg-black/30 px-1.5 py-0.5 text-center font-mono text-xs"
                  />
                  <span>日</span>
                </span>
              )}
            </label>
            <button
              type="button"
              onClick={handleCreate}
              className="tactile-btn-primary rounded-xl px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              保存模板
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
