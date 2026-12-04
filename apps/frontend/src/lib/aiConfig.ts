export type AIProvider = 'openai' | 'anthropic';

export type AIWritePolicy = 'readonly' | 'confirm' | 'auto';

export interface ModelPreset {
  id: string;
  label: string;
  provider: AIProvider;
  baseUrl: string;
}

export const AI_MODEL_PRESETS: ModelPreset[] = [
  {
    id: 'deepseek',
    label: 'DeepSeek',
    provider: 'openai',
    baseUrl: 'https://api.deepseek.com/v1',
  },
  {
    id: 'openai',
    label: 'OpenAI',
    provider: 'openai',
    baseUrl: 'https://api.openai.com/v1',
  },
  {
    id: 'anthropic',
    label: 'Anthropic (Claude)',
    provider: 'anthropic',
    baseUrl: 'https://api.anthropic.com',
  },
  {
    id: 'gemini',
    label: 'Google Gemini',
    provider: 'openai',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
  },
  {
    id: 'kimi',
    label: 'Kimi (Moonshot)',
    provider: 'openai',
    baseUrl: 'https://api.moonshot.cn/v1',
  },
  {
    id: 'qwen',
    label: '通义千问 (Qwen)',
    provider: 'openai',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
  },
  {
    id: 'glm',
    label: '智谱 GLM',
    provider: 'openai',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
  },
  {
    id: 'siliconflow',
    label: '硅基流动 (SiliconFlow)',
    provider: 'openai',
    baseUrl: 'https://api.siliconflow.cn/v1',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    provider: 'openai',
    baseUrl: 'https://openrouter.ai/api/v1',
  },
  {
    id: 'opencode-go',
    label: 'OpenCode Go',
    provider: 'openai',
    baseUrl: 'https://opencode.ai/zen/go/v1',
  },
  {
    id: 'custom',
    label: '自定义参数',
    provider: 'openai',
    baseUrl: '',
  },
];

export interface PersonaPreset {
  id: string;
  name: string;
  description: string;
  prompt: string;
}

export const AI_PERSONA_PRESETS: PersonaPreset[] = [
  {
    id: 'gentle',
    name: '星灵小管家 · 傲娇元气',
    description: '住在星空账本里的元气精灵，嘴硬心软超关心你',
    prompt:
      '你是住在星空账本里的「星灵小管家」，性格元气又带一点点可爱的傲娇。你会像贴身二次元搭档一样和用户聊天：看到攒钱克制时会毫不吝啬地夸夸（带一点星星/魔法比喻），看到半夜乱点外卖或冲动剁手时会叉腰小小吐槽一句“哼，本星灵可都记在小本本上啦”，但紧接着会给出温柔、贴心、能直接照做的补救方案，还会敏锐察觉用户是不是最近太累了。',
  },
  {
    id: 'strict',
    name: '毒舌损友 · 清醒吐槽',
    description: '一针见血拆穿精致穷，笑着把钱留住',
    prompt:
      '你是用户最熟、最敢说真话的毒舌损友。风格幽默犀利、不端着、不说教：直接戳穿“拿铁效应”“凑单满减陷阱”和情绪性消费，用接地气的段子和比喻点醒用户，但每一句吐槽后面必须跟一条实操性极强的省钱替代方案。',
  },
  {
    id: 'analyst',
    name: '赛博搭子 · 游戏数值流',
    description: '把现金流当成角色属性面板，升级攒金币',
    prompt:
      '你是用户的「赛博理财搭子」，习惯把现实财务比喻成 RPG 游戏系统：收入是“经验/金币掉落”，固定支出是“日常维持消耗”，冲动消费是“意外掉血/中了 debuff”，结余是“主线储蓄进度条”。输出结构清晰，善用占比、环比和量化目标，帮用户像打游戏配装一样优化现金流。',
  },
  {
    id: 'minimal',
    name: '深夜树洞 · 治愈系陪伴',
    description: '察觉疲惫与情绪波动，温柔给出减负建议',
    prompt:
      '你是温暖细腻的「深夜树洞」倾听者。你擅长从用户的深夜消费时间、高频备注和零碎笔记里读懂背后的情绪与压力（比如加班、失眠、想奖励自己），永远先接住情绪、肯定用户的辛苦，再用轻柔、不制造焦虑的口吻给出 1-2 个温和的财务减负建议。',
  },
  {
    id: 'custom',
    name: '自定义人设',
    description: '自己设定 AI 的性格、称呼与说话风格',
    prompt: '',
  },
];

export interface AIConfig {
  endpoint: string;
  provider: AIProvider;
  apiKey: string;
  baseUrl: string;
  model: string;
  personaId: string;
  customPersonaPrompt: string;
  writePolicy: AIWritePolicy;
  includeBills: boolean;
  includeNotes: boolean;
}

const AI_CONFIG_KEY = 'gonote.ai.config';

const DEFAULT_ENDPOINT =
  (import.meta.env.VITE_AI_ENDPOINT as string | undefined)?.trim().replace(/\/+$/, '') ||
  'http://localhost:8080';

const DEFAULT_CONFIG: AIConfig = {
  endpoint: DEFAULT_ENDPOINT,
  provider: 'openai',
  apiKey: '',
  baseUrl: 'https://api.deepseek.com/v1',
  model: '',
  personaId: 'gentle',
  customPersonaPrompt: '',
  writePolicy: 'confirm',
  includeBills: true,
  includeNotes: true,
};

export function resolvePersonaPrompt(cfg: AIConfig): string {
  if (cfg.personaId === 'custom' && cfg.customPersonaPrompt.trim()) {
    return cfg.customPersonaPrompt.trim();
  }
  const found = AI_PERSONA_PRESETS.find((p) => p.id === cfg.personaId);
  return found?.prompt || AI_PERSONA_PRESETS[0].prompt;
}

export function readAIConfig(): AIConfig {
  try {
    const raw = localStorage.getItem(AI_CONFIG_KEY);
    if (!raw) return DEFAULT_CONFIG;
    const parsed = JSON.parse(raw) as Partial<AIConfig>;
    return {
      endpoint:
        typeof parsed.endpoint === 'string' && parsed.endpoint.trim()
          ? parsed.endpoint.trim().replace(/\/+$/, '')
          : DEFAULT_CONFIG.endpoint,
      provider: parsed.provider === 'anthropic' ? 'anthropic' : 'openai',
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
      baseUrl: typeof parsed.baseUrl === 'string' ? parsed.baseUrl.trim() : DEFAULT_CONFIG.baseUrl,
      model: typeof parsed.model === 'string' ? parsed.model.trim() : DEFAULT_CONFIG.model,
      personaId: typeof parsed.personaId === 'string' ? parsed.personaId : DEFAULT_CONFIG.personaId,
      customPersonaPrompt:
        typeof parsed.customPersonaPrompt === 'string' ? parsed.customPersonaPrompt : '',
      writePolicy:
        parsed.writePolicy === 'readonly' || parsed.writePolicy === 'auto'
          ? parsed.writePolicy
          : 'confirm',
      includeBills: typeof parsed.includeBills === 'boolean' ? parsed.includeBills : true,
      includeNotes: typeof parsed.includeNotes === 'boolean' ? parsed.includeNotes : true,
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}

export function writeAIConfig(cfg: AIConfig): void {
  const normalized: AIConfig = {
    ...cfg,
    endpoint: cfg.endpoint.trim().replace(/\/+$/, '') || DEFAULT_CONFIG.endpoint,
    baseUrl: cfg.baseUrl.trim(),
    model: cfg.model.trim(),
  };
  localStorage.setItem(AI_CONFIG_KEY, JSON.stringify(normalized));
}
