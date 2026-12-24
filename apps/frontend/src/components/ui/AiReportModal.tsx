import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { localLedgerService } from '../../services/local/ledgerService';
import { noteService } from '../../services/noteService';
import type { MonthlySummary } from '../../types';
import { formatCents } from '../../lib/export';
import { readAIConfig } from '../../lib/aiConfig';
import { buildAnthropicUrl, buildHeaders, normalizeBaseUrl, performRequest } from '../../lib/aiModelClient';
import { hapticSuccess } from '../../lib/haptics';
import { useBackHandler } from '../../lib/backStack';

interface AiReportModalProps {
  open: boolean;
  month: string;
  onClose: () => void;
}

export const AiReportModal: React.FC<AiReportModalProps> = ({ open, month, onClose }) => {
  useBackHandler(open, onClose);
  const [summary, setSummary] = useState<MonthlySummary | null>(null);
  const [noteCountMonth, setNoteCountMonth] = useState(0);
  const [reportText, setReportText] = useState('');
  const [loading, setLoading] = useState(false);
  const [sourceLabel, setSourceLabel] = useState<'ai' | 'local'>('local');

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setReportText('');

    void (async () => {
      try {
        const [sum, notesRes] = await Promise.all([
          localLedgerService.getMonthlySummary(month),
          noteService.getAll({ page_size: 80 }),
        ]);
        if (cancelled) return;
        setSummary(sum);
        const monthNotes = (notesRes.notes || []).filter((n) =>
          (n.updated_at || n.created_at).startsWith(month),
        );
        setNoteCountMonth(monthNotes.length);

        const topExpense = [...(sum.by_category || [])]
          .sort((a, b) => b.total_cents - a.total_cents)
          .slice(0, 5);

        const localFallback = [
          `### ${month} 手账月度复盘`,
          `- **本月结余**：¥${formatCents(sum.net_cents)}（收入 ¥${formatCents(sum.total_income_cents)} / 支出 ¥${formatCents(sum.total_expense_cents)}，共 ${sum.tx_count} 笔）`,
          `- **手账产出**：本月记录了 **${monthNotes.length}** 篇笔记`,
          topExpense.length > 0
            ? `- **主要开销去向**：${topExpense.map((c) => `${c.category_name}（¥${formatCents(c.total_cents)}）`).join('、')}`
            : `- **开销概况**：本月暂无支出记录`,
          `- **小建议**：${
            sum.total_expense_cents > sum.total_income_cents && sum.total_income_cents > 0
              ? '本月支出高于收入，建议为高频支出分类设置月度预算上限。'
              : '收支节奏保持得不错，继续保持日常记账与复盘的好习惯！'
          }`,
        ].join('\n');

        const aiCfg = readAIConfig();
        if (!aiCfg.apiKey.trim() || !aiCfg.baseUrl.trim()) {
          setSourceLabel('local');
          setReportText(localFallback);
          return;
        }

        const prompt = `请用温暖、精炼的中文为我生成一份 ${month} 月度手账与财务复盘（控制在 220 字以内，使用 Markdown 列表，包含收支点评、高频消费洞察和下月行动建议）：
- 收入：¥${formatCents(sum.total_income_cents)}，支出：¥${formatCents(sum.total_expense_cents)}，结余：¥${formatCents(sum.net_cents)}，共 ${sum.tx_count} 笔
- 支出前五分类：${topExpense.map((c) => `${c.category_name}: ¥${formatCents(c.total_cents)}`).join('; ') || '无'}
- 本月笔记数：${monthNotes.length} 篇，最近标题：${monthNotes.slice(0, 5).map((n) => n.title).join(' / ') || '无'}`;

        const headers = buildHeaders(aiCfg.provider, aiCfg.apiKey, true);
        if (aiCfg.provider === 'anthropic') {
          const url = buildAnthropicUrl(aiCfg.baseUrl, 'messages');
          const res = await performRequest(url, 'POST', headers, {
            model: aiCfg.model,
            max_tokens: 512,
            messages: [{ role: 'user', content: prompt }],
          });
          const data = res.data as { content?: Array<{ text?: string }> };
          const text = data?.content?.map((c) => c.text || '').join('') || '';
          if (res.status >= 200 && res.status < 300 && text.trim()) {
            setSourceLabel('ai');
            setReportText(text.trim());
            hapticSuccess();
            return;
          }
        } else {
          const url = `${normalizeBaseUrl(aiCfg.baseUrl)}/chat/completions`;
          const res = await performRequest(url, 'POST', headers, {
            model: aiCfg.model,
            messages: [{ role: 'user', content: prompt }],
            temperature: 0.7,
          });
          const data = res.data as { choices?: Array<{ message?: { content?: string } }> };
          const text = data?.choices?.[0]?.message?.content || '';
          if (res.status >= 200 && res.status < 300 && text.trim()) {
            setSourceLabel('ai');
            setReportText(text.trim());
            hapticSuccess();
            return;
          }
        }
        setSourceLabel('local');
        setReportText(localFallback);
      } catch {
        if (!cancelled) {
          setSourceLabel('local');
          setReportText(`### ${month} 月度复盘\n暂时无法连接 AI 模型，请检查网络或设置页 API Key 配置。`);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, month]);

  if (!open) return null;

  const topCategories = [...(summary?.by_category || [])]
    .sort((a, b) => b.total_cents - a.total_cents)
    .slice(0, 4);
  const maxCatCents = topCategories[0]?.total_cents || 1;

  return createPortal(
    <div
      className="fixed inset-0 z-[9995] flex items-center justify-center bg-black/45 p-4 backdrop-blur-md folder-overlay-backdrop-in"
      onClick={onClose}
    >
      <div
        className="liquid-glass-panel liquid-spring-in flex max-h-[84vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-black/8 dark:border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-primary text-[22px]">auto_awesome</span>
            <div>
              <h3 className="text-base font-bold text-gray-900 dark:text-white">{month} 手账与财务复盘</h3>
              <p className="text-[10px] text-gray-500 dark:text-gray-300">
                {sourceLabel === 'ai' ? '由已配置 AI 模型深度生成' : '本地智能统计摘要（配置 AI 密钥可解锁深度点评）'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="frosted-squircle-light flex h-8 w-8 items-center justify-center rounded-full text-gray-600 dark:text-gray-200 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Metric Pills */}
          {summary && (
            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="tactile-card rounded-2xl p-2.5">
                <div className="text-[10px] text-gray-500">本月收入</div>
                <div className="mt-0.5 text-sm font-bold text-cyan-500 font-mono">
                  +¥{formatCents(summary.total_income_cents)}
                </div>
              </div>
              <div className="tactile-card rounded-2xl p-2.5">
                <div className="text-[10px] text-gray-500">本月支出</div>
                <div className="mt-0.5 text-sm font-bold text-rose-500 font-mono">
                  -¥{formatCents(summary.total_expense_cents)}
                </div>
              </div>
              <div className="tactile-card rounded-2xl p-2.5">
                <div className="text-[10px] text-gray-500">记录笔记</div>
                <div className="mt-0.5 text-sm font-bold text-primary font-mono">{noteCountMonth} 篇</div>
              </div>
            </div>
          )}

          {/* Top Expense Bars */}
          {topCategories.length > 0 && (
            <div className="tactile-card rounded-2xl p-3.5 space-y-2">
              <div className="text-xs font-bold text-gray-800 dark:text-gray-100">主要支出分布</div>
              {topCategories.map((c) => (
                <div key={c.category_name} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-gray-700 dark:text-gray-200">{c.category_name}</span>
                    <span className="font-mono font-semibold text-rose-500">¥{formatCents(c.total_cents)}</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-rose-400 to-amber-400"
                      style={{ width: `${Math.max(8, Math.round((c.total_cents / maxCatCents) * 100))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* AI / Summary Narrative */}
          <div className="tactile-card rounded-2xl p-4 text-xs sm:text-sm leading-relaxed text-gray-700 dark:text-gray-200">
            {loading ? (
              <div className="flex items-center justify-center gap-2 py-6 text-primary">
                <span className="animate-spin rounded-full h-4 w-4 border-2 border-primary border-t-transparent" />
                <span>正在生成本月复盘卡片...</span>
              </div>
            ) : (
              <div className="prose prose-sm dark:prose-invert max-w-none">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{reportText}</ReactMarkdown>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
};
