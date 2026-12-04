import { useState, useRef, useEffect, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  AI_PERSONA_PRESETS,
  readAIConfig,
  resolvePersonaPrompt,
  writeAIConfig,
} from '../lib/aiConfig';
import { localLedgerService } from '../services/local/ledgerService';
import { localAIMemoryService } from '../services/local/aiMemoryService';
import { noteService } from '../services/noteService';
import { runDirectAIChat } from '../lib/aiChatClient';
import { htmlToPreview } from '../lib/preview';
import { SelectMenu } from './ui/SelectMenu';
import type { TransactionType } from '../types';

export interface PendingAction {
  id: string;
  type: 'create_transaction' | 'delete_transaction' | 'create_note' | 'update_note';
  summary: string;
  payload: Record<string, unknown>;
  status?: 'pending' | 'done' | 'rejected';
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  actions?: PendingAction[];
  failedPrompt?: string;
  thinkingSteps?: string[];
  thinkingText?: string;
  isThinking?: boolean;
  thinkingOpen?: boolean;
}

const WELCOME_MSG: ChatMessage = {
  id: 'welcome',
  role: 'assistant',
  content:
    '你好！我是你的个人财务与生活助手。你可以让我帮你分析消费、制定预算，或者直接用日常语言让我帮你记一笔账、新建或润色笔记。',
};

const QUICK_PROMPTS = [
  '帮我记一笔今天午饭花了 35 元，微信支付',
  '分析本月消费习惯，看看哪里能省钱',
  '结合账单和笔记，聊聊我最近的状态',
  '帮我制定下个月的预算建议',
];

async function executePendingAction(action: PendingAction): Promise<void> {
  const p = action.payload;
  switch (action.type) {
    case 'create_transaction': {
      const txType: TransactionType = p.tx_type === 'income' ? 'income' : 'expense';
      const amountCents = Math.trunc(Number(p.amount_cents ?? 0));
      if (!Number.isFinite(amountCents) || amountCents <= 0) {
        throw new Error('无效金额');
      }
      const accounts = await localLedgerService.getAccounts();
      const acctName = typeof p.account_name === 'string' ? p.account_name.trim() : '';
      const matchedAcct = acctName ? accounts.find((a) => a.name.includes(acctName)) : undefined;
      const accountId = matchedAcct?.id ?? accounts[0]?.id;
      if (!accountId) throw new Error('未找到可用账户');

      const categories = await localLedgerService.getCategories(txType);
      const catName = typeof p.category_name === 'string' ? p.category_name.trim() : '';
      let catId = catName ? categories.find((c) => c.name.includes(catName))?.id : undefined;
      if (!catId && catName) {
        const created = await localLedgerService.createCategory({ name: catName, tx_type: txType });
        catId = created.id;
      }

      await localLedgerService.createTransaction({
        account_id: accountId,
        category_id: catId ?? categories[0]?.id,
        tx_type: txType,
        amount_cents: amountCents,
        merchant: typeof p.merchant === 'string' ? p.merchant : undefined,
        note: typeof p.note === 'string' ? p.note : undefined,
      });
      break;
    }
    case 'delete_transaction': {
      const txId = typeof p.transaction_id === 'string' ? p.transaction_id : '';
      if (!txId) throw new Error('缺少账单 ID');
      await localLedgerService.deleteTransaction(txId);
      break;
    }
    case 'create_note': {
      const title = typeof p.title === 'string' ? p.title.trim() : 'AI 新建笔记';
      const content = typeof p.content === 'string' ? p.content : '';
      await noteService.create({ title, content });
      break;
    }
    case 'update_note': {
      let noteId = typeof p.note_id === 'string' ? p.note_id.trim() : '';
      const title = typeof p.title === 'string' ? p.title.trim() : '';
      const content = typeof p.content === 'string' ? p.content : '';
      if (!noteId && title) {
        const res = await noteService.getAll({ search: title, page_size: 5 });
        noteId = res.notes[0]?.id ?? '';
      }
      if (!noteId) throw new Error('未找到需要修改的笔记');
      await noteService.update(noteId, {
        title: title || undefined,
        content,
      });
      break;
    }
  }
}

const AiAdvisor = () => {
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME_MSG]);
  const [personaId, setPersonaId] = useState(() => readAIConfig().personaId);
  const [showPrompts, setShowPrompts] = useState(true);
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const saved = await localAIMemoryService.listMessages(30);
        if (!cancelled && saved.length > 0) {
          setMessages(saved.map((m) => ({ id: m.id, role: m.role, content: m.content })));
          setShowPrompts(false);
        }
      } catch (err) {
        console.warn('Failed to load AI history:', err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handlePersonaSwitch = (nextId: string) => {
    setPersonaId(nextId);
    const cfg = readAIConfig();
    writeAIConfig({ ...cfg, personaId: nextId });
    const found = AI_PERSONA_PRESETS.find((p) => p.id === nextId);
    if (found) toast.success(`已切换为「${found.name}」`);
  };

  const handleClearHistory = async () => {
    try {
      await localAIMemoryService.clearMessages();
      setMessages([WELCOME_MSG]);
      setShowPrompts(true);
      toast.success('已清空对话');
    } catch {
      toast.error('清空失败');
    }
  };

  const handleConfirmAction = async (msgId: string, action: PendingAction) => {
    try {
      await executePendingAction(action);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? {
                ...m,
                actions: m.actions?.map((a) =>
                  a.id === action.id ? { ...a, status: 'done' } : a,
                ),
              }
            : m,
        ),
      );
      toast.success(`已执行：${action.summary}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '执行失败');
    }
  };

  const handleRejectAction = (msgId: string, actionId: string) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId
          ? {
              ...m,
              actions: m.actions?.map((a) =>
                a.id === actionId ? { ...a, status: 'rejected' } : a,
              ),
            }
          : m,
      ),
    );
    toast('已取消该操作');
  };

  const executeChatForAssistant = async (
    assistantId: string,
    trimmed: string,
    historyPayload: Array<{ role: 'user' | 'assistant'; content: string }>,
  ) => {
    const cfg = readAIConfig();
    setIsStreaming(true);

    try {
      const month = new Date().toISOString().slice(0, 7);
      const [transactions, notesRes, memories] = await Promise.all([
        cfg.includeBills ? localLedgerService.listTransactions({ month, limit: 200 }) : Promise.resolve([]),
        cfg.includeNotes ? noteService.getAll({ page_size: 30 }) : Promise.resolve({ notes: [] }),
        localAIMemoryService.listMemories().catch(() => []),
      ]);

      const directRes = await runDirectAIChat({
        provider: cfg.provider,
        baseUrl: cfg.baseUrl,
        apiKey: cfg.apiKey,
        model: cfg.model,
        message: trimmed,
        history: historyPayload,
        personaPrompt: resolvePersonaPrompt(cfg),
        longTermMemories: memories.map((m) => m.content),
        writePolicy: cfg.writePolicy,
        transactions: transactions.map((tx) => ({
          id: tx.id,
          account_name: tx.account_name ?? '',
          category_name: tx.category_name ?? '未分类',
          tx_type: tx.tx_type,
          amount_cents: tx.amount_cents,
          merchant: tx.merchant ?? '',
          note: tx.note ?? '',
          occurred_at: tx.occurred_at,
        })),
        notes: (notesRes.notes || []).map((n) => ({
          id: n.id,
          title: n.title,
          tags: (n.tags || []).map((t) => t.name),
          content: htmlToPreview(n.content || '', 1500),
          updated_at: n.updated_at,
        })),
        onProgress: (ev) => {
          setMessages((prev) =>
            prev.map((m) => {
              if (m.id !== assistantId) return m;
              if (ev.type === 'thinking') {
                return {
                  ...m,
                  thinkingText: m.thinkingText ? `${m.thinkingText}\n\n${ev.text}` : ev.text,
                };
              }
              return {
                ...m,
                thinkingSteps: [...(m.thinkingSteps ?? []), ev.text],
              };
            }),
          );
        },
      });

      const fullReply = directRes.reply;
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? { ...m, content: fullReply, isThinking: false, failedPrompt: undefined }
            : m,
        ),
      );

      if (directRes.actions.length > 0) {
        if (cfg.writePolicy === 'auto') {
          for (const act of directRes.actions) {
            try {
              await executePendingAction(act);
              toast.success(`AI 已自动执行：${act.summary}`);
            } catch (actErr) {
              toast.error(`自动执行失败：${actErr instanceof Error ? actErr.message : ''}`);
            }
          }
          const doneActions = directRes.actions.map((a) => ({ ...a, status: 'done' as const }));
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, actions: doneActions } : m)),
          );
        } else if (cfg.writePolicy === 'confirm') {
          const pendingActions = directRes.actions.map((a) => ({
            ...a,
            status: 'pending' as const,
          }));
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, actions: pendingActions } : m)),
          );
        }
      }

      if (fullReply) {
        void localAIMemoryService.appendMessage('assistant', fullReply).catch(() => undefined);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '请求失败';
      toast.error(`AI 请求失败: ${msg}`);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                isThinking: false,
                failedPrompt: trimmed,
                content: `暂无法连接 AI 服务（${msg}）。请检查设置或点击下方按钮重试。`,
              }
            : m,
        ),
      );
    } finally {
      setIsStreaming(false);
    }
  };

  const sendPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || isStreaming) return;

    const userMsg: ChatMessage = { id: `${Date.now()}-u`, role: 'user', content: trimmed };
    const assistantId = `${Date.now()}-a`;

    const historyPayload = messages
      .filter((m) => m.id !== 'welcome' && !m.failedPrompt)
      .slice(-10)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [
      ...prev,
      userMsg,
      {
        id: assistantId,
        role: 'assistant',
        content: '',
        thinkingSteps: [],
        thinkingText: '',
        isThinking: true,
        thinkingOpen: true,
      },
    ]);
    setInput('');
    if (inputRef.current) inputRef.current.value = '';
    setShowPrompts(false);

    void localAIMemoryService.appendMessage('user', trimmed).catch(() => undefined);
    await executeChatForAssistant(assistantId, trimmed, historyPayload);
  };

  const handleRetryMessage = async (assistantId: string, promptText: string) => {
    if (isStreaming) return;
    const targetIdx = messages.findIndex((m) => m.id === assistantId);
    const priorMessages = targetIdx > 0 ? messages.slice(0, targetIdx) : messages;
    const historyPayload = priorMessages
      .filter((m) => m.id !== 'welcome' && !m.failedPrompt)
      .slice(-10)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) =>
      prev.map((m) =>
        m.id === assistantId
          ? {
              ...m,
              content: '',
              failedPrompt: undefined,
              thinkingSteps: [],
              thinkingText: '',
              isThinking: true,
              thinkingOpen: true,
            }
          : m,
      ),
    );
    await executeChatForAssistant(assistantId, promptText, historyPayload);
  };

  const toggleThinking = (msgId: string) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, thinkingOpen: !m.thinkingOpen } : m)),
    );
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const liveValue = inputRef.current?.value ?? input;
    void sendPrompt(liveValue);
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 max-w-4xl w-full mx-auto p-3 sm:p-5 gap-3">
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <span className="material-symbols-outlined text-[18px]">smart_toy</span>
          </div>
          <SelectMenu
            ariaLabel="选择 AI 角色风格"
            compact
            value={personaId}
            onChange={handlePersonaSwitch}
            options={AI_PERSONA_PRESETS.map((p) => ({
              value: p.id,
              label: p.name,
              description: p.description,
            }))}
          />
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            title="展开/收起快捷提问"
            onClick={() => setShowPrompts((v) => !v)}
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-border-light dark:border-white/15 text-gray-500 hover:text-primary cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">
              {showPrompts ? 'expand_less' : 'bolt'}
            </span>
          </button>
          <button
            type="button"
            title="清空对话"
            onClick={() => void handleClearHistory()}
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-border-light dark:border-white/15 text-gray-500 hover:text-rose-500 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">delete_sweep</span>
          </button>
          <Link
            to="/settings"
            title="AI 模型配置"
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-border-light dark:border-white/15 text-gray-500 hover:text-primary"
          >
            <span className="material-symbols-outlined text-[18px]">settings</span>
          </Link>
        </div>
      </div>

      {/* Collapsible Quick Prompts */}
      {showPrompts && (
        <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide shrink-0">
          {QUICK_PROMPTS.map((q) => (
            <button
              key={q}
              type="button"
              disabled={isStreaming}
              onClick={() => void sendPrompt(q)}
              className="whitespace-nowrap rounded-full border border-border-light dark:border-white/15 bg-card-light dark:bg-card-dark px-3 py-1.5 text-xs font-medium text-gray-700 dark:text-gray-200 hover:border-primary hover:text-primary disabled:opacity-40 cursor-pointer"
            >
              {q}
            </button>
          ))}
        </div>
      )}

      {/* Chat Messages */}
      <div className="flex-1 overflow-y-auto rounded-2xl border border-border-light dark:border-border-dark bg-card-light/90 dark:bg-card-dark/90 p-4 space-y-4">
        {messages.map((m) => (
          <div key={m.id} className="space-y-2">
            <div className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-primary text-white rounded-br-sm whitespace-pre-wrap'
                    : 'bg-gray-100 dark:bg-[#241E4E] text-gray-800 dark:text-gray-100 rounded-bl-sm'
                }`}
              >
                {m.role === 'assistant' &&
                  (m.isThinking || (m.thinkingSteps && m.thinkingSteps.length > 0) || m.thinkingText) && (
                    <div className="mb-2.5 rounded-xl border border-primary/25 bg-white/70 dark:bg-[#171236]/80 px-3 py-2 text-xs">
                      <button
                        type="button"
                        onClick={() => toggleThinking(m.id)}
                        className="flex w-full items-center justify-between gap-2 text-left font-semibold text-primary cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5">
                          <span
                            className={`material-symbols-outlined text-[15px] ${
                              m.isThinking ? 'animate-spin' : ''
                            }`}
                          >
                            {m.isThinking ? 'progress_activity' : 'psychology'}
                          </span>
                          {m.isThinking
                            ? '模型思考中...'
                            : `模型思考过程（${m.thinkingSteps?.length ?? 0} 步）`}
                        </span>
                        <span className="material-symbols-outlined text-[16px]">
                          {m.thinkingOpen ? 'expand_less' : 'expand_more'}
                        </span>
                      </button>

                      {m.thinkingOpen && (
                        <div className="mt-2 space-y-1.5 border-t border-primary/15 pt-2 text-[11px] text-gray-600 dark:text-gray-300">
                          {m.thinkingSteps?.map((step, idx) => (
                            <div key={idx} className="flex items-start gap-1.5">
                              <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-primary/70" />
                              <span>{step}</span>
                            </div>
                          ))}
                          {m.thinkingText && (
                            <pre className="mt-1.5 max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg bg-black/5 dark:bg-black/30 p-2 font-sans text-[11px] text-gray-600 dark:text-gray-300">
                              {m.thinkingText}
                            </pre>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                <div className="whitespace-pre-wrap">
                  {m.content || (m.isThinking ? '正在思考并准备回复...' : '')}
                </div>

                {m.failedPrompt && (
                  <div className="mt-2.5 flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isStreaming}
                      onClick={() => void handleRetryMessage(m.id, m.failedPrompt!)}
                      className="inline-flex items-center gap-1 rounded-xl bg-primary/15 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/25 disabled:opacity-40 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[15px]">refresh</span>
                      重新发送
                    </button>
                  </div>
                )}
              </div>
            </div>

            {m.actions && m.actions.length > 0 && (
              <div className="space-y-2 pl-1">
                {m.actions.map((act) => (
                  <div
                    key={act.id}
                    className="max-w-[88%] rounded-2xl border border-primary/30 bg-primary/10 px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2"
                  >
                    <span className="font-medium text-gray-800 dark:text-gray-100">
                      {act.summary}
                    </span>
                    {act.status === 'pending' ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleConfirmAction(m.id, act)}
                          className="rounded-lg bg-primary px-2.5 py-1 font-semibold text-white hover:bg-primary/90 cursor-pointer"
                        >
                          确认执行
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRejectAction(m.id, act.id)}
                          className="rounded-lg border border-border-light dark:border-white/20 px-2.5 py-1 text-gray-600 dark:text-gray-300 cursor-pointer"
                        >
                          取消
                        </button>
                      </div>
                    ) : (
                      <span
                        className={`font-medium ${
                          act.status === 'done' ? 'text-emerald-500' : 'text-gray-400'
                        }`}
                      >
                        {act.status === 'done' ? '已执行' : '已取消'}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {/* Input Bar */}
      <form onSubmit={handleSubmit} className="flex gap-2 shrink-0">
        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onInput={(e) => setInput(e.currentTarget.value)}
          onCompositionEnd={(e) => setInput(e.currentTarget.value)}
          placeholder="输入你想问的问题，或让我帮你记一笔账 / 润色笔记..."
          readOnly={isStreaming}
          className="flex-1 rounded-2xl border border-border-light dark:border-border-dark bg-card-light dark:bg-card-dark px-4 py-3 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary"
        />
        <button
          type="submit"
          disabled={isStreaming}
          className="flex items-center justify-center rounded-2xl bg-primary px-4 py-3 text-white hover:bg-primary/90 disabled:opacity-40 cursor-pointer"
        >
          <span className="material-symbols-outlined text-[20px]">send</span>
        </button>
      </form>
    </div>
  );
};

export default AiAdvisor;
