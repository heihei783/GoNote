import type { AIProvider, AIWritePolicy } from './aiConfig';
import {
  buildAnthropicUrl,
  buildHeaders,
  extractErrorMessage,
  normalizeBaseUrl,
  performRequest,
} from './aiModelClient';

export interface BillTransactionContext {
  id: string;
  account_name: string;
  category_name: string;
  tx_type: string;
  amount_cents: number;
  merchant: string;
  note: string;
  occurred_at: string;
}

export interface NoteContext {
  id: string;
  title: string;
  tags: string[];
  content: string;
  updated_at: string;
}

export interface ChatActionProposal {
  id: string;
  type: 'create_transaction' | 'delete_transaction' | 'create_note' | 'update_note';
  summary: string;
  payload: Record<string, unknown>;
}

export interface VisualWidgetProposal {
  id: string;
  title: string;
  html: string;
  height: number;
}

export interface ChatProgressEvent {
  type: 'step' | 'thinking' | 'tool_call' | 'tool_result';
  text: string;
}

export interface DirectChatRequest {
  provider: AIProvider;
  baseUrl: string;
  apiKey: string;
  model: string;
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  personaPrompt: string;
  longTermMemories: string[];
  writePolicy: AIWritePolicy;
  transactions: BillTransactionContext[];
  notes: NoteContext[];
  disabledTools?: string[];
  images?: string[];
  currentTime?: string;
  weatherSummary?: string;
  onProgress?: (event: ChatProgressEvent) => void;
}

export interface DirectChatResponse {
  reply: string;
  actions: ChatActionProposal[];
  visuals: VisualWidgetProposal[];
}

const BASE_ADVISOR_PROMPT = `你是本地开源记账与笔记应用 GoNote 的个人财务与生活洞察助手。
工作准则：
1. 当用户询问账单、消费、预算或近期笔记内容时，必须主动调用工具获取精确数据（切勿自己心算金额或编造不存在的账单/笔记）。
2. 当用户希望用图表、看板或更直观的界面展示消费分析、收支对比或计划时，可调用 render_visual_view 工具传入自包含的 HTML/SVG/CSS 代码直接渲染在聊天界面中。
3. 回答使用中文，金额以元为单位，建议具体可落地。`;

function formatCents(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(cents));
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

function buildSystemPrompt(req: DirectChatRequest): string {
  const parts = [BASE_ADVISOR_PROMPT, `\n【角色与回答风格】\n${req.personaPrompt.trim()}`];

  const mems = req.longTermMemories.map((m) => m.trim()).filter(Boolean);
  if (mems.length > 0) {
    parts.push(`\n【长期记忆（关于用户的已知习惯与偏好）】\n${mems.map((m) => `- ${m}`).join('\n')}`);
  }

  const nowStr = req.currentTime?.trim() || new Date().toLocaleString('zh-CN', { hour12: false, weekday: 'long' });
  const envLines = [`- 当前时间：${nowStr}`];
  if (req.weatherSummary?.trim()) {
    envLines.push(`- 当前所在位置与天气：${req.weatherSummary.trim()}`);
  }
  parts.push(`\n【当前时间与天气环境】\n${envLines.join('\n')}`);

  let policyText =
    '当前为手动确认模式，当用户要求记账、删账或润色/新建笔记时，请调用对应写入工具生成待确认操作，并向用户说明等待其点击确认。';
  if (req.writePolicy === 'readonly') {
    policyText = '当前为完全只读限制模式，你只能查询和分析数据，无法修改任何账单或笔记。';
  } else if (req.writePolicy === 'auto') {
    policyText =
      '当前为自动执行模式，当用户要求记账、删账或润色/新建笔记时，请直接调用对应写入工具，客户端会自动保存。';
  }
  parts.push(`\n【数据修改权限】\n${policyText}`);

  return parts.join('\n');
}

function summarizeSpending(txs: BillTransactionContext[], month?: string) {
  let incomeCents = 0;
  let expenseCents = 0;
  let txCount = 0;
  const catTotals = new Map<string, { total: number; count: number }>();

  for (const tx of txs) {
    if (month && tx.occurred_at.slice(0, 7) !== month) continue;
    txCount++;
    if (tx.tx_type === 'income') {
      incomeCents += tx.amount_cents;
      continue;
    }
    expenseCents += tx.amount_cents;
    const cat = tx.category_name || '未分类';
    const prev = catTotals.get(cat) ?? { total: 0, count: 0 };
    catTotals.set(cat, { total: prev.total + tx.amount_cents, count: prev.count + 1 });
  }

  const topCategories = Array.from(catTotals.entries())
    .sort((a, b) => b[1].total - a[1].total)
    .map(([category, { total, count }]) => ({
      category,
      total_yuan: formatCents(total),
      count,
      percentage: expenseCents > 0 ? Math.round((total / expenseCents) * 1000) / 10 : 0,
    }));

  return {
    scope: month || 'all',
    total_income_yuan: formatCents(incomeCents),
    total_expense_yuan: formatCents(expenseCents),
    net_yuan: formatCents(incomeCents - expenseCents),
    tx_count: txCount,
    top_expense_categories: topCategories,
  };
}

function queryTransactions(
  txs: BillTransactionContext[],
  args: { month?: string; category?: string; keyword?: string; tx_type?: string; limit?: number },
) {
  const limit = Math.min(Math.max(Number(args.limit) || 10, 1), 20);
  const kw = (args.keyword ?? '').trim().toLowerCase();
  const cat = (args.category ?? '').trim().toLowerCase();

  let matchedCount = 0;
  const items: Array<Record<string, string>> = [];

  for (const tx of txs) {
    if (args.month && tx.occurred_at.slice(0, 7) !== args.month) continue;
    if (args.tx_type && tx.tx_type !== args.tx_type) continue;
    if (cat && !tx.category_name.toLowerCase().includes(cat)) continue;
    if (kw) {
      const hay = `${tx.merchant} ${tx.note} ${tx.category_name}`.toLowerCase();
      if (!hay.includes(kw)) continue;
    }
    matchedCount++;
    if (items.length < limit) {
      items.push({
        id: tx.id,
        occurred_at: tx.occurred_at,
        tx_type: tx.tx_type,
        amount_yuan: formatCents(tx.amount_cents),
        category: tx.category_name,
        account: tx.account_name,
        merchant: tx.merchant,
        note: tx.note,
      });
    }
  }
  return { matched_count: matchedCount, items };
}

function detectSpendingPatterns(txs: BillTransactionContext[]) {
  let lateNightCount = 0;
  let weekendCents = 0;
  let weekdayCents = 0;
  const merchantMap = new Map<string, { total: number; count: number }>();

  for (const tx of txs) {
    if (tx.tx_type === 'income') continue;
    const d = new Date(tx.occurred_at);
    if (!Number.isNaN(d.getTime())) {
      const hour = d.getHours();
      if (hour >= 22 || hour < 5) lateNightCount++;
      const day = d.getDay();
      if (day === 0 || day === 6) {
        weekendCents += tx.amount_cents;
      } else {
        weekdayCents += tx.amount_cents;
      }
    }
    const m = (tx.merchant || tx.category_name || '其他').trim();
    const prev = merchantMap.get(m) ?? { total: 0, count: 0 };
    merchantMap.set(m, { total: prev.total + tx.amount_cents, count: prev.count + 1 });
  }

  const topMerchants = Array.from(merchantMap.entries())
    .sort((a, b) => b[1].total - a[1].total)
    .slice(0, 5)
    .map(([merchant, { total, count }]) => ({
      merchant,
      total_yuan: formatCents(total),
      count,
    }));

  return {
    late_night_expense_count: lateNightCount,
    weekend_expense_yuan: formatCents(weekendCents),
    weekday_expense_yuan: formatCents(weekdayCents),
    top_merchants: topMerchants,
  };
}

function searchNotes(notes: NoteContext[], args: { keyword?: string; tag?: string; limit?: number }) {
  const limit = Math.min(Math.max(Number(args.limit) || 8, 1), 15);
  const kw = (args.keyword ?? '').trim().toLowerCase();
  const tag = (args.tag ?? '').trim().toLowerCase();

  const items: Array<Record<string, unknown>> = [];
  let matchedCount = 0;

  for (const n of notes) {
    if (tag && !n.tags.some((t) => t.toLowerCase().includes(tag))) continue;
    if (kw && !`${n.title} ${n.content}`.toLowerCase().includes(kw)) continue;
    matchedCount++;
    if (items.length < limit) {
      items.push({
        id: n.id,
        title: n.title,
        tags: n.tags,
        snippet: n.content.slice(0, 160),
        updated_at: n.updated_at,
      });
    }
  }
  return { matched_count: matchedCount, items };
}

function getNoteDetail(notes: NoteContext[], args: { note_id?: string; title?: string }) {
  const titleQuery = (args.title ?? '').trim().toLowerCase();
  for (const n of notes) {
    if (
      (args.note_id && n.id === args.note_id) ||
      (titleQuery && n.title.toLowerCase().includes(titleQuery))
    ) {
      return {
        found: true,
        id: n.id,
        title: n.title,
        tags: n.tags,
        content: n.content.slice(0, 2000),
        updated_at: n.updated_at,
      };
    }
  }
  return { found: false };
}

interface ToolDef {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

const READ_TOOLS: ToolDef[] = [
  {
    name: 'summarize_spending',
    description:
      'Summarize user income, expenses, net balance, and category breakdown from their local bill records.',
    parameters: {
      type: 'object',
      properties: {
        month: { type: 'string', description: 'Optional YYYY-MM filter; omit for all records' },
      },
    },
  },
  {
    name: 'query_transactions',
    description:
      'Query specific bill transactions filtered by month, category, keyword, or type (expense/income).',
    parameters: {
      type: 'object',
      properties: {
        month: { type: 'string', description: 'Optional YYYY-MM filter' },
        category: { type: 'string', description: 'Optional category name filter' },
        keyword: { type: 'string', description: 'Optional keyword to match merchant or note' },
        tx_type: { type: 'string', enum: ['expense', 'income'], description: 'Filter by type' },
        limit: { type: 'number', description: 'Max items to return (default 10, max 20)' },
      },
    },
  },
  {
    name: 'detect_spending_patterns',
    description:
      'Detect behavioral patterns such as late-night expenses, weekend vs weekday spending, and top merchants.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'search_notes',
    description:
      'Search the user private local notes by keyword or tag, returning matching titles and snippets.',
    parameters: {
      type: 'object',
      properties: {
        keyword: { type: 'string', description: 'Optional keyword' },
        tag: { type: 'string', description: 'Optional tag name' },
        limit: { type: 'number', description: 'Max notes to return (default 8)' },
      },
    },
  },
  {
    name: 'get_note_detail',
    description: 'Read the full content of a specific private note by note_id or title.',
    parameters: {
      type: 'object',
      properties: {
        note_id: { type: 'string', description: 'Target note ID' },
        title: { type: 'string', description: 'Target note title' },
      },
    },
  },
  {
    name: 'render_visual_view',
    description:
      'Render a self-contained HTML/SVG/CSS visual widget (such as pie/bar charts, spending dashboards, or summary cards) directly inside the chat UI.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Widget title shown in the card header' },
        html: {
          type: 'string',
          description:
            'Self-contained HTML/SVG/CSS (and optional inline script) snippet to render inside a sandboxed iframe',
        },
        height: {
          type: 'number',
          description: 'Optional height in px (default 280, min 160, max 520)',
        },
      },
      required: ['title', 'html'],
    },
  },
];

const WRITE_TOOLS: ToolDef[] = [
  {
    name: 'create_transaction',
    description: 'Propose recording a new expense or income transaction from natural language.',
    parameters: {
      type: 'object',
      properties: {
        tx_type: { type: 'string', enum: ['expense', 'income'] },
        amount_yuan: { type: 'number', description: 'Amount in RMB yuan (e.g. 38.5)' },
        category_name: { type: 'string', description: 'Category name e.g. 餐饮美食, 交通出行' },
        account_name: { type: 'string', description: 'Account name e.g. 微信钱包, 支付宝, 现金' },
        merchant: { type: 'string', description: 'Merchant or short summary' },
        note: { type: 'string', description: 'Optional note' },
      },
      required: ['tx_type', 'amount_yuan'],
    },
  },
  {
    name: 'delete_transaction',
    description: 'Propose deleting a specific transaction by its ID.',
    parameters: {
      type: 'object',
      properties: {
        transaction_id: { type: 'string', description: 'ID of the transaction to delete' },
        reason: { type: 'string', description: 'Brief reason for deletion' },
      },
      required: ['transaction_id'],
    },
  },
  {
    name: 'create_note',
    description: 'Propose creating a new local note.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Note title' },
        content: { type: 'string', description: 'Note content' },
        tags: { type: 'array', items: { type: 'string' }, description: 'Optional tag names' },
      },
      required: ['title', 'content'],
    },
  },
  {
    name: 'update_note',
    description: 'Propose updating or polishing an existing local note.',
    parameters: {
      type: 'object',
      properties: {
        note_id: { type: 'string', description: 'Target note ID from search_notes' },
        title: { type: 'string', description: 'Updated title or existing title to match' },
        content: { type: 'string', description: 'Updated or polished note content' },
      },
      required: ['content'],
    },
  },
];

function executeTool(
  name: string,
  rawArgs: unknown,
  req: DirectChatRequest,
  actions: ChatActionProposal[],
  visuals: VisualWidgetProposal[],
): unknown {
  const args = (rawArgs && typeof rawArgs === 'object' ? rawArgs : {}) as Record<string, unknown>;
  switch (name) {
    case 'summarize_spending':
      return summarizeSpending(req.transactions, typeof args.month === 'string' ? args.month : undefined);
    case 'query_transactions':
      return queryTransactions(req.transactions, {
        month: typeof args.month === 'string' ? args.month : undefined,
        category: typeof args.category === 'string' ? args.category : undefined,
        keyword: typeof args.keyword === 'string' ? args.keyword : undefined,
        tx_type: typeof args.tx_type === 'string' ? args.tx_type : undefined,
        limit: typeof args.limit === 'number' ? args.limit : undefined,
      });
    case 'detect_spending_patterns':
      return detectSpendingPatterns(req.transactions);
    case 'search_notes':
      return searchNotes(req.notes, {
        keyword: typeof args.keyword === 'string' ? args.keyword : undefined,
        tag: typeof args.tag === 'string' ? args.tag : undefined,
        limit: typeof args.limit === 'number' ? args.limit : undefined,
      });
    case 'get_note_detail':
      return getNoteDetail(req.notes, {
        note_id: typeof args.note_id === 'string' ? args.note_id : undefined,
        title: typeof args.title === 'string' ? args.title : undefined,
      });
    case 'render_visual_view': {
      const title = typeof args.title === 'string' && args.title.trim() ? args.title.trim() : '可视化图表';
      const html = typeof args.html === 'string' ? args.html : '';
      if (!html.trim()) {
        return { rendered: false, error: 'html cannot be empty' };
      }
      const rawHeight = Number(args.height ?? 280);
      const height = Number.isFinite(rawHeight) ? Math.min(Math.max(Math.round(rawHeight), 160), 520) : 280;
      visuals.push({
        id: `${Date.now()}-v-${visuals.length}`,
        title,
        html,
        height,
      });
      return { rendered: true, title };
    }
    case 'create_transaction': {
      if (req.writePolicy === 'readonly') return { queued: false, summary: '当前为只读模式' };
      const amountYuan = Number(args.amount_yuan ?? 0);
      const cents = Math.round(amountYuan * 100);
      if (!Number.isFinite(cents) || cents <= 0) {
        return { queued: false, summary: '金额必须大于 0' };
      }
      const txType = args.tx_type === 'income' ? 'income' : 'expense';
      const categoryName = typeof args.category_name === 'string' ? args.category_name : '';
      const accountName = typeof args.account_name === 'string' ? args.account_name : '';
      const summary = `记一笔${txType === 'income' ? '收入' : '支出'} ¥${amountYuan.toFixed(2)}（${categoryName || '未分类'} · ${accountName || '默认账户'}）`;
      actions.push({
        id: `${Date.now()}-${actions.length}`,
        type: 'create_transaction',
        summary,
        payload: {
          tx_type: txType,
          amount_cents: cents,
          category_name: categoryName,
          account_name: accountName,
          merchant: typeof args.merchant === 'string' ? args.merchant : '',
          note: typeof args.note === 'string' ? args.note : '',
        },
      });
      return { queued: true, summary };
    }
    case 'delete_transaction': {
      if (req.writePolicy === 'readonly') return { queued: false, summary: '当前为只读模式' };
      const txId = typeof args.transaction_id === 'string' ? args.transaction_id : '';
      const summary = `删除账单（ID: ${txId}）`;
      actions.push({
        id: `${Date.now()}-${actions.length}`,
        type: 'delete_transaction',
        summary,
        payload: {
          transaction_id: txId,
          reason: typeof args.reason === 'string' ? args.reason : '',
        },
      });
      return { queued: true, summary };
    }
    case 'create_note': {
      if (req.writePolicy === 'readonly') return { queued: false, summary: '当前为只读模式' };
      const title = typeof args.title === 'string' ? args.title : 'AI 新建笔记';
      const summary = `新建笔记《${title}》`;
      actions.push({
        id: `${Date.now()}-${actions.length}`,
        type: 'create_note',
        summary,
        payload: {
          title,
          content: typeof args.content === 'string' ? args.content : '',
          tags: Array.isArray(args.tags) ? args.tags : [],
        },
      });
      return { queued: true, summary };
    }
    case 'update_note': {
      if (req.writePolicy === 'readonly') return { queued: false, summary: '当前为只读模式' };
      const title = typeof args.title === 'string' ? args.title : '';
      const noteId = typeof args.note_id === 'string' ? args.note_id : '';
      const summary = `更新/润色笔记《${title || noteId}》`;
      actions.push({
        id: `${Date.now()}-${actions.length}`,
        type: 'update_note',
        summary,
        payload: {
          note_id: noteId,
          title,
          content: typeof args.content === 'string' ? args.content : '',
        },
      });
      return { queued: true, summary };
    }
    default:
      return { error: `Unknown tool: ${name}` };
  }
}

function buildOpenAIUserContent(message: string, images?: string[]): unknown {
  if (!images || images.length === 0) return message;
  return [
    { type: 'text', text: message },
    ...images.map((url) => ({ type: 'image_url', image_url: { url } })),
  ];
}

function buildAnthropicUserContent(message: string, images?: string[]): unknown {
  if (!images || images.length === 0) return message;
  const blocks: Array<Record<string, unknown>> = [];
  for (const dataUrl of images) {
    const match = /^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/.exec(dataUrl);
    if (match) {
      blocks.push({
        type: 'image',
        source: {
          type: 'base64',
          media_type: match[1],
          data: match[2],
        },
      });
    }
  }
  blocks.push({ type: 'text', text: message });
  return blocks;
}

async function runOpenAIChat(
  req: DirectChatRequest,
  tools: ToolDef[],
  actions: ChatActionProposal[],
  visuals: VisualWidgetProposal[],
): Promise<string> {
  const url = `${normalizeBaseUrl(req.baseUrl)}/chat/completions`;
  const headers = buildHeaders('openai', req.apiKey, true);
  const messages: Array<Record<string, unknown>> = [
    { role: 'system', content: buildSystemPrompt(req) },
    ...req.history.slice(-10).map((m) => ({ role: m.role, content: m.content })),
    { role: 'user', content: buildOpenAIUserContent(req.message, req.images) },
  ];

  const openAITools = tools.map((t) => ({
    type: 'function',
    function: {
      name: t.name,
      description: t.description,
      parameters: t.parameters,
    },
  }));

  let useTools = openAITools.length > 0;
  for (let step = 0; step < 6; step++) {
    req.onProgress?.({
      type: 'step',
      text: step === 0 ? '正在连接模型并分析需求...' : `第 ${step + 1} 轮推理中...`,
    });

    const body: Record<string, unknown> = {
      model: req.model,
      messages,
    };
    if (useTools) {
      body.tools = openAITools;
    }

    const res = await performRequest(url, 'POST', headers, body);
    if (res.status < 200 || res.status >= 300) {
      // Fallback without tools if the selected model/endpoint rejects tool definitions.
      if (useTools && step === 0 && res.status === 400 && /tool|function/i.test(res.text)) {
        useTools = false;
        req.onProgress?.({ type: 'step', text: '当前模型不支持工具调用，切换为纯对话模式...' });
        continue;
      }
      throw new Error(extractErrorMessage(res));
    }

    const data = (res.data ?? {}) as {
      choices?: Array<{
        message?: {
          content?: string | null;
          reasoning_content?: string | null;
          tool_calls?: Array<{
            id: string;
            function?: { name?: string; arguments?: string };
          }>;
        };
      }>;
    };
    const msg = data.choices?.[0]?.message;
    if (!msg) {
      throw new Error('模型未返回有效回复');
    }

    if (typeof msg.reasoning_content === 'string' && msg.reasoning_content.trim()) {
      req.onProgress?.({ type: 'thinking', text: msg.reasoning_content.trim() });
    }

    const toolCalls = msg.tool_calls ?? [];
    if (toolCalls.length === 0) {
      req.onProgress?.({ type: 'step', text: '思考完成，已生成回复' });
      return (msg.content ?? '').trim() || '已完成。';
    }

    messages.push({
      role: 'assistant',
      content: msg.content ?? null,
      tool_calls: toolCalls,
    });

    for (const tc of toolCalls) {
      const fnName = tc.function?.name ?? '';
      req.onProgress?.({ type: 'tool_call', text: `调用工具：${fnName}` });
      let parsedArgs: unknown = {};
      try {
        parsedArgs = tc.function?.arguments ? JSON.parse(tc.function.arguments) : {};
      } catch {
        parsedArgs = {};
      }
      const result = executeTool(fnName, parsedArgs, req, actions, visuals);
      req.onProgress?.({ type: 'tool_result', text: `工具 ${fnName} 已返回结果` });
      messages.push({
        role: 'tool',
        tool_call_id: tc.id,
        content: JSON.stringify(result),
      });
    }
  }

  return '已处理完成相关操作。';
}

async function runAnthropicChat(
  req: DirectChatRequest,
  tools: ToolDef[],
  actions: ChatActionProposal[],
  visuals: VisualWidgetProposal[],
): Promise<string> {
  const url = buildAnthropicUrl(req.baseUrl, 'messages');
  const headers = buildHeaders('anthropic', req.apiKey, true);
  const system = buildSystemPrompt(req);
  const messages: Array<Record<string, unknown>> = [
    ...req.history.slice(-10).map((m) => ({ role: m.role, content: m.content })),
    { role: 'user', content: buildAnthropicUserContent(req.message, req.images) },
  ];

  const anthropicTools = tools.map((t) => ({
    name: t.name,
    description: t.description,
    input_schema: t.parameters,
  }));

  for (let step = 0; step < 6; step++) {
    req.onProgress?.({
      type: 'step',
      text: step === 0 ? '正在连接模型并分析需求...' : `第 ${step + 1} 轮推理中...`,
    });

    const body: Record<string, unknown> = {
      model: req.model,
      max_tokens: 2048,
      system,
      messages,
      tools: anthropicTools,
    };

    const res = await performRequest(url, 'POST', headers, body);
    if (res.status < 200 || res.status >= 300) {
      throw new Error(extractErrorMessage(res));
    }

    const data = (res.data ?? {}) as {
      content?: Array<{
        type?: string;
        text?: string;
        thinking?: string;
        id?: string;
        name?: string;
        input?: unknown;
      }>;
    };
    const blocks = data.content ?? [];
    const thinkingBlocks = blocks
      .filter((b) => b.type === 'thinking' && typeof b.thinking === 'string')
      .map((b) => b.thinking?.trim() ?? '')
      .filter(Boolean);
    if (thinkingBlocks.length > 0) {
      req.onProgress?.({ type: 'thinking', text: thinkingBlocks.join('\n\n') });
    }

    const toolUses = blocks.filter((b) => b.type === 'tool_use');
    const textReply = blocks
      .filter((b) => b.type === 'text' && typeof b.text === 'string')
      .map((b) => b.text)
      .join('\n')
      .trim();

    if (toolUses.length === 0) {
      req.onProgress?.({ type: 'step', text: '思考完成，已生成回复' });
      return textReply || '已完成。';
    }

    messages.push({ role: 'assistant', content: blocks });
    const toolResults = [];
    for (const tu of toolUses) {
      const fnName = tu.name ?? '';
      req.onProgress?.({ type: 'tool_call', text: `调用工具：${fnName}` });
      const result = executeTool(fnName, tu.input, req, actions, visuals);
      req.onProgress?.({ type: 'tool_result', text: `工具 ${fnName} 已返回结果` });
      toolResults.push({
        type: 'tool_result',
        tool_use_id: tu.id,
        content: JSON.stringify(result),
      });
    }
    messages.push({
      role: 'user',
      content: toolResults,
    });
  }

  return '已处理完成相关操作。';
}

export async function runDirectAIChat(req: DirectChatRequest): Promise<DirectChatResponse> {
  if (!req.baseUrl.trim()) {
    throw new Error('请先在「设置」中填写模型 API Base URL');
  }
  if (!req.apiKey.trim()) {
    throw new Error('请先在「设置」中填写 API Key');
  }
  if (!req.model.trim()) {
    throw new Error('请先在「设置」中填写或获取模型名称');
  }

  const disabledSet = new Set(req.disabledTools ?? []);
  const baseTools = req.writePolicy === 'readonly' ? READ_TOOLS : [...READ_TOOLS, ...WRITE_TOOLS];
  const tools = baseTools.filter((t) => !disabledSet.has(t.name));
  const actions: ChatActionProposal[] = [];
  const visuals: VisualWidgetProposal[] = [];

  const reply =
    req.provider === 'anthropic'
      ? await runAnthropicChat(req, tools, actions, visuals)
      : await runOpenAIChat(req, tools, actions, visuals);

  return { reply, actions, visuals };
}
