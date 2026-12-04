/**
 * Password hashing for the local vault.
 *
 * The Go backend stores bcrypt hashes; a phone-only vault never compares hashes
 * with a server, so PBKDF2-SHA256 through WebCrypto is used instead: it is the
 * only password KDF that is available in every WebView (and in Node, which is
 * what the tests run on) without shipping a native dependency.
 *
 * The parameters are stored next to the hash so a future upgrade can raise the
 * cost without invalidating existing accounts.
 */

const DEFAULT_ITERATIONS = 210_000;
const SALT_BYTES = 16;
const HASH_BYTES = 32;

export interface PasswordHash {
  hash: string;
  salt: string;
  iter: number;
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function derive(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: salt as unknown as BufferSource, iterations, hash: 'SHA-256' },
    key,
    HASH_BYTES * 8,
  );
  return new Uint8Array(bits);
}

export async function hashPassword(password: string, iterations = DEFAULT_ITERATIONS): Promise<PasswordHash> {
  const salt = new Uint8Array(SALT_BYTES);
  crypto.getRandomValues(salt);
  const hash = await derive(password, salt, iterations);
  return { hash: toBase64(hash), salt: toBase64(salt), iter: iterations };
}

export async function verifyPassword(
  password: string,
  stored: PasswordHash,
): Promise<boolean> {
  const salt = fromBase64(stored.salt);
  const candidate = await derive(password, salt, stored.iter);
  const expected = fromBase64(stored.hash);
  if (candidate.length !== expected.length) return false;

  // Constant-time comparison: a length-varying or early-return compare leaks
  // information about the stored hash.
  let diff = 0;
  for (let i = 0; i < candidate.length; i += 1) diff |= candidate[i] ^ expected[i];
  return diff === 0;
}

/** Opaque session token; the vault never leaves the device, so no JWT is needed. */
export function randomToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Cheap local email validation (the backend relies on Gin's `email` validator). */
export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}
