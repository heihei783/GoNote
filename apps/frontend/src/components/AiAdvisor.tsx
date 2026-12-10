import { useState, useRef, useEffect, type ChangeEvent, type FormEvent } from 'react';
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
import { runDirectAIChat, type VisualWidgetProposal } from '../lib/aiChatClient';
import { fetchCurrentWeather, formatWeatherSummary, readCachedWeather } from '../lib/weather';
import { htmlToPreview } from '../lib/preview';
import { SelectMenu } from './ui/SelectMenu';
import { LiveOrb } from './ui/live-orb';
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
  images?: string[];
  actions?: PendingAction[];
  visuals?: VisualWidgetProposal[];
  failedPrompt?: string;
  failedImages?: string[];
}

interface LiveThinkingState {
  visible: boolean;
  active: boolean;
  targetId: string;
  steps: string[];
  text: string;
}

function buildVisualSrcDoc(html: string): string {
  const trimmed = html.trim();
  if (/<!doctype|<html/i.test(trimmed)) return trimmed;
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 12px;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    color: #1e293b;
    background: transparent;
  }
  @media (prefers-color-scheme: dark) {
    body { color: #f1f5f9; }
  }
</style>
</head>
<body>${trimmed}</body>
</html>`;
}
async function compressImageToDataUrl(file: File, maxDim = 1280): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('解析图片失败'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(typeof reader.result === 'string' ? reader.result : '');
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = typeof reader.result === 'string' ? reader.result : '';
    };
    reader.readAsDataURL(file);
  });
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
  const [pendingImages, setPendingImages] = useState<string[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [liveThinking, setLiveThinking] = useState<LiveThinkingState>({
    visible: false,
    active: false,
    targetId: '',
    steps: [],
    text: '',
  });
  const inputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const thinkingScrollRef = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    if (thinkingScrollRef.current) {
      thinkingScrollRef.current.scrollTop = thinkingScrollRef.current.scrollHeight;
    }
  }, [liveThinking.steps, liveThinking.text]);

  const handleImageSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file);
      if (dataUrl) {
        setPendingImages((prev) => [...prev.slice(-2), dataUrl]);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '图片处理失败');
    }
  };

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
    images?: string[],
  ) => {
    const cfg = readAIConfig();
    setIsStreaming(true);
    setLiveThinking({
      visible: true,
      active: true,
      targetId: assistantId,
      steps: ['正在准备上下文与工具...'],
      text: '',
    });

    try {
      const month = new Date().toISOString().slice(0, 7);
      const cachedWeather = readCachedWeather();
      const [transactions, notesRes, memories, weatherSnapshot] = await Promise.all([
        cfg.includeBills ? localLedgerService.listTransactions({ month, limit: 200 }) : Promise.resolve([]),
        cfg.includeNotes ? noteService.getAll({ page_size: 30 }) : Promise.resolve({ notes: [] }),
        localAIMemoryService.listMemories().catch(() => []),
        cachedWeather
          ? Promise.resolve(cachedWeather)
          : Promise.race([
              fetchCurrentWeather().catch(() => null),
              new Promise<null>((resolve) => setTimeout(() => resolve(null), 2500)),
            ]),
      ]);

      const currentTime = new Date().toLocaleString('zh-CN', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        weekday: 'long',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });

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
        disabledTools: cfg.disabledTools,
        images,
        currentTime,
        weatherSummary: weatherSnapshot ? formatWeatherSummary(weatherSnapshot) : undefined,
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
          setLiveThinking((prev) => {
            if (ev.type === 'thinking') {
              return {
                ...prev,
                text: prev.text ? `${prev.text}\n${ev.text}` : ev.text,
              };
            }
            return {
              ...prev,
              steps: [...prev.steps, ev.text],
            };
          });
        },
      });

      const fullReply = directRes.reply;
      setLiveThinking((prev) => ({ ...prev, active: false }));
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                content: fullReply,
                visuals: directRes.visuals.length > 0 ? directRes.visuals : undefined,
                failedPrompt: undefined,
                failedImages: undefined,
              }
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
      setLiveThinking((prev) => ({
        ...prev,
        active: false,
        steps: [...prev.steps, `请求异常：${msg}`],
      }));
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                failedPrompt: trimmed,
                failedImages: images,
                content: `暂无法连接 AI 服务（${msg}）。请检查设置或点击下方按钮重试。`,
              }
            : m,
        ),
      );
    } finally {
      setIsStreaming(false);
    }
  };

  const sendPrompt = async (promptText: string, customImages?: string[]) => {
    if (isStreaming) return;
    const imgs = customImages ?? pendingImages;
    const trimmed =
      promptText.trim() ||
      (imgs.length > 0 ? '请识别这张账单/小票图片中的金额、商户、分类和支付方式，并帮我记账。' : '');
    if (!trimmed) return;

    const userMsg: ChatMessage = {
      id: `${Date.now()}-u`,
      role: 'user',
      content: trimmed,
      images: imgs.length > 0 ? imgs : undefined,
    };
    const assistantId = `${Date.now()}-a`;

    const historyPayload = messages
      .filter((m) => m.id !== 'welcome' && !m.failedPrompt)
      .slice(-10)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, userMsg, { id: assistantId, role: 'assistant', content: '' }]);
    setInput('');
    setPendingImages([]);
    if (inputRef.current) inputRef.current.value = '';
    setShowPrompts(false);

    void localAIMemoryService.appendMessage('user', trimmed).catch(() => undefined);
    await executeChatForAssistant(assistantId, trimmed, historyPayload, imgs);
  };

  const handleRetryMessage = async (
    assistantId: string,
    promptText: string,
    images?: string[],
  ) => {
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
          ? { ...m, content: '', failedPrompt: undefined, failedImages: undefined }
          : m,
      ),
    );
    await executeChatForAssistant(assistantId, promptText, historyPayload, images);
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
          <div className="flex h-8 w-8 shrink-0 items-center justify-center">
            <LiveOrb
              variant="webgl"
              colors={['#9B7BFF', '#67E8F9', '#FCD34D']}
              size={30}
              interactive={false}
              blink={true}
            />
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
            {m.role === 'assistant' && liveThinking.visible && liveThinking.targetId === m.id && (
              <div className="max-w-[88%] rounded-2xl border border-primary/30 bg-card-light/95 dark:bg-[#19143B]/95 px-3.5 py-2 shadow-sm">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="flex items-center gap-1.5 font-semibold text-primary min-w-0 truncate">
                    <LiveOrb
                      variant="webgl"
                      colors={['#9B7BFF', '#67E8F9', '#FCD34D']}
                      size={16}
                      interactive={false}
                      blink={liveThinking.active}
                    />
                    <span className="truncate">
                      {liveThinking.active
                        ? `思考中 · ${liveThinking.steps[liveThinking.steps.length - 1] ?? '处理中...'}`
                        : `思考完成（${liveThinking.steps.length} 步）`}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setLiveThinking((prev) => ({ ...prev, visible: false }))}
                    className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer shrink-0"
                    title="关闭思考窗口"
                  >
                    <span className="material-symbols-outlined text-[15px]">close</span>
                  </button>
                </div>
                <div
                  ref={thinkingScrollRef}
                  className="mt-1.5 max-h-20 overflow-y-auto space-y-1 border-t border-primary/10 pt-1.5 text-[11px] text-gray-600 dark:text-gray-300"
                >
                  {liveThinking.steps.map((s, idx) => (
                    <div key={idx} className="flex items-center gap-1.5 truncate">
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary/70" />
                      <span className="truncate">{s}</span>
                    </div>
                  ))}
                  {liveThinking.text && (
                    <div className="whitespace-pre-wrap rounded-lg bg-black/5 dark:bg-black/30 px-2 py-1 text-[11px] text-gray-600 dark:text-gray-300">
                      {liveThinking.text}
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-primary text-white rounded-br-sm whitespace-pre-wrap'
                    : 'bg-gray-100 dark:bg-[#241E4E] text-gray-800 dark:text-gray-100 rounded-bl-sm'
                }`}
              >
                {m.images && m.images.length > 0 && (
                  <div className="mb-2 flex flex-wrap gap-1.5">
                    {m.images.map((src, idx) => (
                      <img
                        key={idx}
                        src={src}
                        alt="已上传图片"
                        className="h-24 w-24 rounded-xl object-cover border border-white/20"
                      />
                    ))}
                  </div>
                )}

                <div className="whitespace-pre-wrap">
                  {m.content || (isStreaming ? '正在生成回复...' : '')}
                </div>

                {m.failedPrompt && (
                  <div className="mt-2.5 flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isStreaming}
                      onClick={() => void handleRetryMessage(m.id, m.failedPrompt!, m.failedImages)}
                      className="inline-flex items-center gap-1 rounded-xl bg-primary/15 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/25 disabled:opacity-40 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[15px]">refresh</span>
                      重新发送
                    </button>
                  </div>
                )}
              </div>
            </div>

            {m.visuals && m.visuals.length > 0 && (
              <div className="space-y-2.5 pl-1">
                {m.visuals.map((v) => (
                  <div
                    key={v.id}
                    className="max-w-[96%] overflow-hidden rounded-2xl border border-primary/30 bg-white/95 dark:bg-[#19143B]/95 shadow-sm"
                  >
                    <div className="flex items-center justify-between border-b border-primary/15 px-3.5 py-2 text-xs font-semibold text-primary">
                      <span className="flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[15px]">web</span>
                        {v.title}
                      </span>
                    </div>
                    <iframe
                      title={v.title}
                      sandbox="allow-scripts"
                      srcDoc={buildVisualSrcDoc(v.html)}
                      style={{ height: `${v.height}px` }}
                      className="w-full border-0 bg-transparent"
                    />
                  </div>
                ))}
              </div>
            )}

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

      {/* Pending Image Preview Strip */}
      {pendingImages.length > 0 && (
        <div className="flex items-center gap-2 shrink-0 overflow-x-auto pb-1">
          {pendingImages.map((src, idx) => (
            <div key={idx} className="relative shrink-0">
              <img
                src={src}
                alt="待发送图片"
                className="h-14 w-14 rounded-xl object-cover border border-primary/40"
              />
              <button
                type="button"
                onClick={() => setPendingImages((prev) => prev.filter((_, i) => i !== idx))}
                className="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-rose-500 text-white text-[12px] shadow cursor-pointer"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Input Bar */}
      <form onSubmit={handleSubmit} className="flex gap-2 shrink-0">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => void handleImageSelect(e)}
        />
        <button
          type="button"
          disabled={isStreaming}
          onClick={() => fileInputRef.current?.click()}
          title="上传账单 / 小票图片自动记账"
          className="flex items-center justify-center rounded-2xl border border-border-light dark:border-border-dark bg-card-light dark:bg-card-dark px-3.5 py-3 text-gray-600 dark:text-gray-200 hover:border-primary hover:text-primary disabled:opacity-40 cursor-pointer"
        >
          <span className="material-symbols-outlined text-[20px]">add_photo_alternate</span>
        </button>
        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onInput={(e) => setInput(e.currentTarget.value)}
          onCompositionEnd={(e) => setInput(e.currentTarget.value)}
          placeholder="输入问题，或上传小票/账单截图让我自动记账..."
          readOnly={isStreaming}
          className="flex-1 min-w-0 rounded-2xl border border-border-light dark:border-border-dark bg-card-light dark:bg-card-dark px-4 py-3 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary"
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
