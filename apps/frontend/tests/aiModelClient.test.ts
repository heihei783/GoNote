import { afterEach, describe, expect, it, vi } from 'vitest';
import { AI_MODEL_PRESETS } from '../src/lib/aiConfig';
import {
  extractModelIds,
  fetchAvailableModels,
  testModelAvailability,
} from '../src/lib/aiModelClient';
import { runDirectAIChat } from '../src/lib/aiChatClient';
import { formatWeatherSummary, mapWmoCode } from '../src/lib/weather';

describe('AI_MODEL_PRESETS', () => {
  it('excludes local ollama and covers major cloud vendors without concrete model names', () => {
    const ids = AI_MODEL_PRESETS.map((p) => p.id);
    expect(ids).not.toContain('ollama');
    expect(ids).toEqual(
      expect.arrayContaining([
        'deepseek',
        'openai',
        'anthropic',
        'gemini',
        'kimi',
        'qwen',
        'glm',
        'siliconflow',
        'openrouter',
        'opencode-go',
        'custom',
      ]),
    );
    for (const preset of AI_MODEL_PRESETS) {
      expect('model' in preset).toBe(false);
    }
  });
});

describe('aiModelClient', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('extracts and sorts model ids from OpenAI and Gemini style payloads', () => {
    expect(
      extractModelIds({
        data: [{ id: 'gpt-4o' }, { id: 'deepseek-chat' }, { id: 'gpt-4o' }],
      }),
    ).toEqual(['deepseek-chat', 'gpt-4o']);

    expect(
      extractModelIds({
        models: [{ name: 'models/gemini-2.5-flash' }, { name: 'models/gemini-2.5-pro' }],
      }),
    ).toEqual(['gemini-2.5-flash', 'gemini-2.5-pro']);
  });

  it('fetches models from OpenAI-compatible and Anthropic endpoints', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ data: [{ id: 'kimi-k2' }, { id: 'glm-4.5' }] }), {
        status: 200,
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const models = await fetchAvailableModels({
      provider: 'openai',
      baseUrl: 'https://opencode.ai/zen/go/v1/',
      apiKey: 'sk-test',
    });

    expect(models).toEqual(['glm-4.5', 'kimi-k2']);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://opencode.ai/zen/go/v1/models',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({ Authorization: 'Bearer sk-test' }),
      }),
    );
  });

  it('tests model availability and retries with max_completion_tokens when needed', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ error: { message: 'Unsupported parameter: max_tokens' } }),
          { status: 400 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ choices: [{ message: { content: 'Hello!' } }] }),
          { status: 200 },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    const res = await testModelAvailability({
      provider: 'openai',
      baseUrl: 'https://api.openai.com/v1',
      apiKey: 'sk-test',
      model: 'o3-mini',
    });

    expect(res.ok).toBe(true);
    expect(res.replyPreview).toBe('Hello!');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('returns failure details when model check fails', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: { message: 'Invalid API key' } }), {
        status: 401,
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const res = await testModelAvailability({
      provider: 'anthropic',
      baseUrl: 'https://api.anthropic.com',
      apiKey: 'bad-key',
      model: 'claude-sonnet-4-20250514',
    });

    expect(res.ok).toBe(false);
    expect(res.error).toContain('HTTP 401: Invalid API key');
  });
});

describe('runDirectAIChat', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('executes OpenAI tool calls and collects proposed actions', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: null,
                  tool_calls: [
                    {
                      id: 'call_1',
                      function: {
                        name: 'create_transaction',
                        arguments: JSON.stringify({
                          tx_type: 'expense',
                          amount_yuan: 35,
                          category_name: '餐饮美食',
                          account_name: '微信钱包',
                          merchant: '午饭',
                        }),
                      },
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: '已为你准备好一笔 35 元的午饭支出，请点击确认保存~' } }],
          }),
          { status: 200 },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    const res = await runDirectAIChat({
      provider: 'openai',
      baseUrl: 'https://api.deepseek.com/v1',
      apiKey: 'sk-test',
      model: 'deepseek-chat',
      message: '帮我记一笔午饭 35 元',
      history: [],
      personaPrompt: '元气小助手',
      longTermMemories: [],
      writePolicy: 'confirm',
      transactions: [],
      notes: [],
    });

    expect(res.reply).toContain('35 元');
    expect(res.actions).toHaveLength(1);
    expect(res.actions[0].type).toBe('create_transaction');
    expect(res.actions[0].payload.amount_cents).toBe(3500);
  });

  it('executes Anthropic tool_use and omits write tools in readonly mode', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          content: [{ type: 'text', text: '本月总支出 100.00 元。' }],
        }),
        { status: 200 },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const res = await runDirectAIChat({
      provider: 'anthropic',
      baseUrl: 'https://api.anthropic.com',
      apiKey: 'sk-ant',
      model: 'claude-sonnet-4-20250514',
      message: '分析本月支出',
      history: [],
      personaPrompt: '温柔',
      longTermMemories: [],
      writePolicy: 'readonly',
      transactions: [],
      notes: [],
    });

    expect(res.reply).toBe('本月总支出 100.00 元。');
    expect(res.actions).toHaveLength(0);
    const bodyArg = JSON.parse((fetchMock.mock.calls[0]?.[1] as { body: string }).body) as {
      tools: Array<{ name: string }>;
    };
    expect(bodyArg.tools.some((t) => t.name === 'create_transaction')).toBe(false);
  });

  it('respects disabledTools and formats multimodal image payloads', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: '已识别小票金额 42.00 元。' } }],
        }),
        { status: 200 },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const res = await runDirectAIChat({
      provider: 'openai',
      baseUrl: 'https://api.openai.com/v1',
      apiKey: 'sk-test',
      model: 'gpt-4o-mini',
      message: '识别小票记账',
      history: [],
      personaPrompt: '温柔',
      longTermMemories: [],
      writePolicy: 'confirm',
      disabledTools: ['delete_transaction', 'search_notes'],
      images: ['data:image/jpeg;base64,AAAA'],
      transactions: [],
      notes: [],
    });

    expect(res.reply).toContain('42.00');
    const bodyArg = JSON.parse((fetchMock.mock.calls[0]?.[1] as { body: string }).body) as {
      messages: Array<{ role: string; content: unknown }>;
      tools: Array<{ function: { name: string } }>;
    };
    const userMsg = bodyArg.messages[bodyArg.messages.length - 1];
    expect(Array.isArray(userMsg.content)).toBe(true);
    expect(bodyArg.tools.some((t) => t.function.name === 'delete_transaction')).toBe(false);
    expect(bodyArg.tools.some((t) => t.function.name === 'search_notes')).toBe(false);
  });

  it('collects render_visual_view widgets for sandboxed chat rendering', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: null,
                  tool_calls: [
                    {
                      id: 'call_vis_1',
                      function: {
                        name: 'render_visual_view',
                        arguments: JSON.stringify({
                          title: '本月消费构成图',
                          html: '<svg width="100" height="100"></svg>',
                          height: 240,
                        }),
                      },
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: '已为你渲染消费构成图。' } }],
          }),
          { status: 200 },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    const res = await runDirectAIChat({
      provider: 'openai',
      baseUrl: 'https://api.openai.com/v1',
      apiKey: 'sk-test',
      model: 'gpt-4o-mini',
      message: '画一个消费构成图',
      history: [],
      personaPrompt: '温柔',
      longTermMemories: [],
      writePolicy: 'readonly',
      transactions: [],
      notes: [],
    });

    expect(res.visuals).toHaveLength(1);
    expect(res.visuals[0].title).toBe('本月消费构成图');
    expect(res.visuals[0].height).toBe(240);
    expect(res.visuals[0].html).toContain('<svg');
  });

  it('injects currentTime and weatherSummary into the system prompt and maps weather codes', async () => {
    const sunny = mapWmoCode(0, true);
    expect(sunny).toEqual({ conditionText: '晴', kind: 'sunny' });
    const rain = mapWmoCode(61, false);
    expect(rain).toEqual({ conditionText: '下雨', kind: 'rain' });
    expect(
      formatWeatherSummary({
        city: '杭州',
        temperatureC: 18,
        weatherCode: 0,
        conditionText: '晴',
        kind: 'sunny',
        isDay: true,
        fetchedAt: Date.now(),
      }),
    ).toBe('杭州 · 晴 18°C');

    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: '今天杭州晴天 18°C，适合出门散步哦~' } }],
        }),
        { status: 200 },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    await runDirectAIChat({
      provider: 'openai',
      baseUrl: 'https://api.deepseek.com/v1',
      apiKey: 'sk-test',
      model: 'deepseek-flash',
      message: '今天适合出门吗',
      history: [],
      personaPrompt: '温柔',
      longTermMemories: [],
      writePolicy: 'readonly',
      currentTime: '2026-12-07 星期一 18:30',
      weatherSummary: '杭州 · 晴 18°C',
      transactions: [],
      notes: [],
    });

    const bodyArg = JSON.parse((fetchMock.mock.calls[0]?.[1] as { body: string }).body) as {
      messages: Array<{ role: string; content: string }>;
    };
    const sysPrompt = bodyArg.messages[0].content;
    expect(sysPrompt).toContain('2026-12-07 星期一 18:30');
    expect(sysPrompt).toContain('杭州 · 晴 18°C');
  });
});
