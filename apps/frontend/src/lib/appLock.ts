export interface AppLockConfig {
  enabled: boolean;
  salt: string;
  hash: string;
  pinLength: number;
}

const APP_LOCK_KEY = 'gonote.security.applock.v1';

async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Deterministic fallback for non-secure test contexts
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h = Math.imul(h ^ input.charCodeAt(i), 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function randomSalt(): string {
  const bytes = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function getAppLockConfig(): AppLockConfig | null {
  try {
    const raw = localStorage.getItem(APP_LOCK_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AppLockConfig>;
    if (!parsed.enabled || !parsed.salt || !parsed.hash) return null;
    return {
      enabled: true,
      salt: parsed.salt,
      hash: parsed.hash,
      pinLength: typeof parsed.pinLength === 'number' ? parsed.pinLength : 4,
    };
  } catch {
    return null;
  }
}

export function isAppLockEnabled(): boolean {
  return getAppLockConfig() !== null;
}

export async function setAppPinLock(pin: string): Promise<void> {
  const normalized = pin.trim();
  if (!/^\d{4,6}$/.test(normalized)) {
    throw new Error('请输入 4~6 位数字密码');
  }
  const salt = randomSalt();
  const hash = await sha256Hex(`${salt}:${normalized}`);
  const cfg: AppLockConfig = {
    enabled: true,
    salt,
    hash,
    pinLength: normalized.length,
  };
  localStorage.setItem(APP_LOCK_KEY, JSON.stringify(cfg));
}

export async function verifyAppPin(pin: string): Promise<boolean> {
  const cfg = getAppLockConfig();
  if (!cfg) return true;
  const candidate = await sha256Hex(`${cfg.salt}:${pin.trim()}`);
  return candidate === cfg.hash;
}

export function clearAppPinLock(): void {
  try {
    localStorage.removeItem(APP_LOCK_KEY);
  } catch {
    // ignore
  }
}
