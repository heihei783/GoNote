import type { User } from '../types';

/**
 * The session bridge between {@link AuthContext} and the local services.
 *
 * Keys are deliberately the same `token` / `user` entries that AuthContext has
 * always written, so the provider and every component stay untouched: services
 * only need a user id to scope their queries.
 */

const TOKEN_KEY = 'token';
const USER_KEY = 'user';

export interface Session {
  token: string | null;
  userId: string | null;
  user: User | null;
}

export function readSession(): Session {
  const token = safeGet(TOKEN_KEY);
  const rawUser = safeGet(USER_KEY);
  let user: User | null = null;
  if (rawUser) {
    try {
      user = JSON.parse(rawUser) as User;
    } catch {
      user = null;
    }
  }
  return { token, userId: user?.id ?? null, user };
}

export function writeSession(token: string, user: User): void {
  safeSet(TOKEN_KEY, token);
  safeSet(USER_KEY, JSON.stringify(user));
}

export function clearSession(): void {
  safeRemove(TOKEN_KEY);
  safeRemove(USER_KEY);
}

export function currentUserId(): string | null {
  return readSession().userId;
}

function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private mode / quota: the in-memory AuthContext state still works.
  }
}

function safeRemove(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
}
