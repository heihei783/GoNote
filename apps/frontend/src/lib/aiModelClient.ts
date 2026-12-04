import { Capacitor, CapacitorHttp } from '@capacitor/core';
import type { AIProvider } from './aiConfig';

export interface ModelConnectionParams {
  provider: AIProvider;
  baseUrl: string;
  apiKey: string;
  model?: string;
}

export interface ModelTestResult {
  ok: boolean;
  latencyMs: number;
  replyPreview?: string;
  error?: string;
}

export interface HttpResult {
  status: number;
  data: unknown;
  text: string;
}

export function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.trim().replace(/\/+$/, '');
}

export function buildAnthropicUrl(baseUrl: string, path: 'models' | 'messages'): string {
  const clean = normalizeBaseUrl(baseUrl);
  return clean.endsWith('/v1') ? `${clean}/${path}` : `${clean}/v1/${path}`;
}

export function buildHeaders(
  provider: AIProvider,
  apiKey: string,
  includeJson = false,
): Record<string, string> {
  const headers: Record<string, string> = {};
  if (includeJson) {
    headers['Content-Type'] = 'application/json';
  }
  if (provider === 'anthropic') {
    headers['x-api-key'] = apiKey.trim();
    headers['anthropic-version'] = '2023-06-01';
    headers['anthropic-dangerous-direct-browser-access'] = 'true';
  } else {
    headers['Authorization'] = `Bearer ${apiKey.trim()}`;
  }
  return headers;
}

export async function performRequest(
  url: string,
  method: 'GET' | 'POST',
  headers: Record<string, string>,
  body?: Record<string, unknown>,
): Promise<HttpResult> {
  if (Capacitor.isNativePlatform()) {
    const res = await CapacitorHttp.request({
      url,
      method,
      headers,
      data: body,
      connectTimeout: 15000,
      readTimeout: 25000,
    });
    const text =
      typeof res.data === 'string'
        ? res.data
        : res.data != null
          ? JSON.stringify(res.data)
          : '';
    return { status: res.status, data: res.data, text };
  }

  const res = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data: unknown = text;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: res.status, data, text };
}

export function extractErrorMessage(res: HttpResult): string {
  if (res.data && typeof res.data === 'object') {
    const obj = res.data as Record<string, unknown>;
    if (obj.error && typeof obj.error === 'object') {
      const errObj = obj.error as Record<string, unknown>;
      if (typeof errObj.message === 'string' && errObj.message.trim()) {
        return `HTTP ${res.status}: ${errObj.message.trim()}`;
      }
    }
    if (typeof obj.error === 'string' && obj.error.trim()) {
      return `HTTP ${res.status}: ${obj.error.trim()}`;
    }
    if (typeof obj.message === 'string' && obj.message.trim()) {
      return `HTTP ${res.status}: ${obj.message.trim()}`;
    }
    if (typeof obj.detail === 'string' && obj.detail.trim()) {
      return `HTTP ${res.status}: ${obj.detail.trim()}`;
    }
  }
  const snippet = res.text.trim().slice(0, 180);
  return snippet ? `HTTP ${res.status}: ${snippet}` : `HTTP ${res.status}`;
}

export function extractModelIds(data: unknown): string[] {
  if (!data || typeof data !== 'object') return [];
  const obj = data as Record<string, unknown>;
  const list = Array.isArray(obj.data)
    ? obj.data
    : Array.isArray(obj.models)
      ? obj.models
      : [];

  const ids = new Set<string>();
  for (const item of list) {
    if (typeof item === 'string' && item.trim()) {
      ids.add(item.trim());
    } else if (item && typeof item === 'object') {
      const rec = item as Record<string, unknown>;
      const rawId =
        typeof rec.id === 'string'
          ? rec.id
          : typeof rec.name === 'string'
            ? rec.name.replace(/^models\//, '')
            : '';
      if (rawId.trim()) {
        ids.add(rawId.trim());
      }
    }
  }
  return Array.from(ids).sort((a, b) => a.localeCompare(b));
}

export async function fetchAvailableModels(params: ModelConnectionParams): Promise<string[]> {
  const baseUrl = normalizeBaseUrl(params.baseUrl);
  const apiKey = params.apiKey.trim();
  if (!baseUrl) {
    throw new Error('请先填写模型 API Base URL');
  }
  if (!apiKey) {
    throw new Error('请先填写 API Key');
  }

  const url =
    params.provider === 'anthropic'
      ? buildAnthropicUrl(baseUrl, 'models')
      : `${baseUrl}/models`;
  const headers = buildHeaders(params.provider, apiKey, false);

  const res = await performRequest(url, 'GET', headers);
  if (res.status < 200 || res.status >= 300) {
    throw new Error(extractErrorMessage(res));
  }

  const models = extractModelIds(res.data);
  if (models.length === 0) {
    throw new Error('接口返回成功，但未解析到可用模型列表');
  }
  return models;
}

function extractReplyPreview(provider: AIProvider, data: unknown): string {
  if (!data || typeof data !== 'object') return '';
  const obj = data as Record<string, unknown>;
  if (provider === 'anthropic') {
    const content = Array.isArray(obj.content) ? obj.content : [];
    const first = content[0] as Record<string, unknown> | undefined;
    return typeof first?.text === 'string' ? first.text.trim().slice(0, 60) : '';
  }
  const choices = Array.isArray(obj.choices) ? obj.choices : [];
  const first = choices[0] as Record<string, unknown> | undefined;
  const msg = first?.message as Record<string, unknown> | undefined;
  return typeof msg?.content === 'string' ? msg.content.trim().slice(0, 60) : '';
}

export async function testModelAvailability(
  params: ModelConnectionParams,
): Promise<ModelTestResult> {
  const baseUrl = normalizeBaseUrl(params.baseUrl);
  const apiKey = params.apiKey.trim();
  const model = (params.model ?? '').trim();

  if (!baseUrl) {
    return { ok: false, latencyMs: 0, error: '请先填写模型 API Base URL' };
  }
  if (!apiKey) {
    return { ok: false, latencyMs: 0, error: '请先填写 API Key' };
  }
  if (!model) {
    return { ok: false, latencyMs: 0, error: '请先填写或选择模型名称' };
  }

  const url =
    params.provider === 'anthropic'
      ? buildAnthropicUrl(baseUrl, 'messages')
      : `${baseUrl}/chat/completions`;
  const headers = buildHeaders(params.provider, apiKey, true);

  const start = performance.now();
  try {
    let payload: Record<string, unknown> =
      params.provider === 'anthropic'
        ? {
            model,
            max_tokens: 16,
            messages: [{ role: 'user', content: 'hi' }],
          }
        : {
            model,
            max_tokens: 16,
            messages: [{ role: 'user', content: 'hi' }],
          };

    let res = await performRequest(url, 'POST', headers, payload);

    // Some newer OpenAI-compatible reasoning models require max_completion_tokens instead of max_tokens.
    if (
      params.provider === 'openai' &&
      res.status === 400 &&
      /max_tokens|max_completion_tokens/i.test(res.text)
    ) {
      payload = {
        model,
        max_completion_tokens: 16,
        messages: [{ role: 'user', content: 'hi' }],
      };
      res = await performRequest(url, 'POST', headers, payload);
    }

    const latencyMs = Math.max(1, Math.round(performance.now() - start));
    if (res.status < 200 || res.status >= 300) {
      return {
        ok: false,
        latencyMs,
        error: extractErrorMessage(res),
      };
    }

    return {
      ok: true,
      latencyMs,
      replyPreview: extractReplyPreview(params.provider, res.data),
    };
  } catch (err) {
    const latencyMs = Math.max(1, Math.round(performance.now() - start));
    return {
      ok: false,
      latencyMs,
      error: err instanceof Error ? err.message : '网络请求失败',
    };
  }
}
