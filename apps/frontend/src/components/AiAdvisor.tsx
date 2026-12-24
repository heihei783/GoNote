import { useState, useRef, useEffect, type ChangeEvent, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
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

const PERSONA_GREETINGS: Record<string, { title: string; subtitle: string }> = {
  gentle: {
    title: '哼，终于想起找本星灵啦？',
    subtitle: '今天花了多少、想记点什么碎碎念，统统交给我吧',
  },
  strict: {
    title: '说吧，今天又为哪笔「精致穷」买单了？',
    subtitle: '把账单或小票扔过来，我帮你算算还能抢救多少',
  },
  analyst: {
    title: '金币面板已上线，准备刷新今日进度',
    subtitle: '记一笔支出/收入，或让我拉一份本月财务战力分析',
  },
  minimal: {
    title: '今天辛苦啦，想随便聊聊吗？',
    subtitle: '不管是记笔小账还是写段心情，我都安静听着',
  },
  custom: {
    title: '随时待命，今天想做点什么？',
    subtitle: '记账、写笔记、查消费或传小票，直接说就行',
  },
};

const QUICK_STARTERS = [
  { icon: 'restaurant', label: '记一笔午饭', prompt: '帮我记一笔今天午饭花了 35 元，微信支付' },
  { icon: 'monitoring', label: '分析本月消费', prompt: '分析本月消费习惯，看看哪里能省钱' },
  { icon: 'edit_note', label: '记录今日状态', prompt: '结合我最近的账单和笔记，聊聊我最近的状态' },
  { icon: 'savings', label: '下月预算建议', prompt: '帮我制定下个月的预算建议' },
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
  const [searchParams] = useSearchParams();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [personaId, setPersonaId] = useState(() => readAIConfig().personaId);
  const [input, setInput] = useState(() => searchParams.get('prompt') || '');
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
      setMessages([]);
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

  const activeGreeting = PERSONA_GREETINGS[personaId] ?? PERSONA_GREETINGS.gentle;

  return (
    <div className="flex-1 flex flex-col min-h-0 max-w-3xl w-full mx-auto px-3 pt-1.5 pb-2 sm:px-5 gap-2.5">
      {/* Sleek Single-Capsule AI Top Bar */}
      <div className="liquid-glass-panel flex items-center justify-between gap-2 rounded-full px-2.5 py-1.5 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center">
            <LiveOrb
              variant="webgl"
              colors={['#9B7BFF', '#67E8F9', '#FCD34D']}
              size={26}
              interactive={false}
              blink={true}
            />
          </div>
          <SelectMenu
            ariaLabel="选择 AI 角色风格"
            compact
            value={personaId}
            onChange={handlePersonaSwitch}
            triggerClassName="!border-0 !bg-transparent !shadow-none !px-1 !py-1"
            options={AI_PERSONA_PRESETS.map((p) => ({
              value: p.id,
              label: p.name,
              description: p.description,
            }))}
          />
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {messages.length > 0 && (
            <button
              type="button"
              title="清空对话"
              onClick={() => void handleClearHistory()}
              className="flex h-8 w-8 items-center justify-center rounded-full text-gray-500 dark:text-gray-300 hover:bg-black/5 dark:hover:bg-white/10 hover:text-rose-500 transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">delete_sweep</span>
            </button>
          )}
          <Link
            to="/settings"
            title="AI 模型配置"
            className="flex h-8 w-8 items-center justify-center rounded-full text-gray-500 dark:text-gray-300 hover:bg-black/5 dark:hover:bg-white/10 hover:text-primary transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]">tune</span>
          </Link>
        </div>
      </div>

      {/* Airy Borderless Chat Area directly over Starry Backdrop */}
      <div className="flex-1 overflow-y-auto px-1 py-2 space-y-3.5">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center px-3 py-6 liquid-spring-in">
            <div className="mb-4 rounded-full p-2 shadow-[0_0_36px_rgba(139,123,255,0.38)]">
              <LiveOrb
                variant="webgl"
                colors={['#9B7BFF', '#67E8F9', '#FCD34D']}
                size={64}
                interactive={false}
                blink={true}
              />
            </div>
            <h2 className="text-base sm:text-lg font-bold tracking-tight text-gray-900 dark:text-white max-w-xs">
              {activeGreeting.title}
            </h2>
            <p className="mt-1.5 text-xs text-gray-500 dark:text-gray-300/80 max-w-xs leading-relaxed">
              {activeGreeting.subtitle}
            </p>

            {/* Compact 2x2 Starter Chips */}
            <div className="mt-6 grid w-full max-w-sm grid-cols-2 gap-2.5">
              {QUICK_STARTERS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  disabled={isStreaming}
                  onClick={() => void sendPrompt(item.prompt)}
                  className="liquid-glass-panel flex items-center gap-2 rounded-2xl px-3 py-2.5 text-left text-xs font-medium text-gray-700 dark:text-gray-200 transition-transform active:scale-95 hover:border-primary/40 disabled:opacity-40 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px] text-primary shrink-0">
                    {item.icon}
                  </span>
                  <span className="truncate">{item.label}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m) => (
            <div key={m.id} className="space-y-2">
              {m.role === 'assistant' && liveThinking.visible && liveThinking.targetId === m.id && (
                <div className="liquid-glass-panel max-w-[88%] rounded-2xl px-3.5 py-2">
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
                  className={`max-w-[86%] rounded-3xl px-4 py-2.5 text-sm leading-relaxed ${
                    m.role === 'user'
                      ? 'tactile-btn-primary text-white rounded-br-md whitespace-pre-wrap'
                      : 'liquid-glass-panel text-gray-800 dark:text-gray-100 rounded-bl-md'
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

                  {m.role === 'assistant' ? (
                    <div className="prose prose-sm dark:prose-invert max-w-none prose-p:my-1 prose-ul:my-1">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>
                        {m.content || (isStreaming ? '正在生成回复...' : '')}
                      </ReactMarkdown>
                    </div>
                  ) : (
                    <div className="whitespace-pre-wrap">{m.content}</div>
                  )}

                  {m.failedPrompt && (
                    <div className="mt-2.5 flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isStreaming}
                        onClick={() => void handleRetryMessage(m.id, m.failedPrompt!, m.failedImages)}
                        className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-3 py-1 text-xs font-semibold text-primary hover:bg-primary/25 disabled:opacity-40 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[14px]">refresh</span>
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
                      className="liquid-glass-panel max-w-[96%] overflow-hidden rounded-2xl"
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
                      className="liquid-glass-panel max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2"
                    >
                      <span className="font-medium text-gray-800 dark:text-gray-100">
                        {act.summary}
                      </span>
                      {act.status === 'pending' ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleConfirmAction(m.id, act)}
                            className="tactile-btn-primary rounded-full px-3 py-1 font-semibold text-white cursor-pointer"
                          >
                            确认执行
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRejectAction(m.id, act.id)}
                            className="tactile-btn rounded-full px-3 py-1 text-gray-600 dark:text-gray-300 cursor-pointer"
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
          ))
        )}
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

      {/* Unified Floating Liquid Glass Composer Pill */}
      <form
        onSubmit={handleSubmit}
        className="liquid-glass-panel flex items-center gap-1.5 rounded-full p-1.5 shrink-0"
      >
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
          title="上传账单 / 小票图片"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-gray-600 dark:text-gray-200 hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-40 cursor-pointer transition-colors"
        >
          <span className="material-symbols-outlined text-[19px]">add_photo_alternate</span>
        </button>
        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onInput={(e) => setInput(e.currentTarget.value)}
          onCompositionEnd={(e) => setInput(e.currentTarget.value)}
          placeholder="说点什么，或发张小票..."
          readOnly={isStreaming}
          className="flex-1 min-w-0 bg-transparent px-1.5 py-1.5 text-sm text-gray-900 dark:text-white placeholder-gray-400 outline-none"
        />
        <button
          type="submit"
          disabled={isStreaming}
          aria-label="发送"
          className="tactile-btn-primary flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white disabled:opacity-40 cursor-pointer"
        >
          <span className="material-symbols-outlined text-[18px]">arrow_upward</span>
        </button>
      </form>
    </div>
  );
};

export default AiAdvisor;
