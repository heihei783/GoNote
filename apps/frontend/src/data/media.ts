import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';

/**
 * Attachment / avatar storage.
 *
 * Bytes never go into SQLite: the database only keeps a `storage_key`, and this
 * module turns that key into something an `<img src>` can load. Splitting them
 * keeps the database small (backups, VACUUM) and lets a 8 MB photo live on the
 * filesystem where it belongs.
 *
 *   Android / iOS -> app-private data directory via @capacitor/filesystem
 *   browser       -> Blob in IndexedDB, exposed through an object URL
 */

export interface MediaMeta {
  mime: string;
  byteSize: number;
}

export interface MediaStore {
  readonly kind: 'native' | 'web' | 'memory';
  /** Persist an uploaded file and return its metadata. */
  putFile(key: string, file: File): Promise<MediaMeta>;
  putBytes(key: string, bytes: Uint8Array, mime: string): Promise<MediaMeta>;
  /** Resolve a storage key to a URL usable by the WebView. */
  resolve(key: string): Promise<string>;
  remove(key: string): Promise<void>;
}

const MEDIA_DIR = 'media';

export function guessMime(file: File): string {
  if (file.type) return file.type;
  const name = file.name.toLowerCase();
  if (name.endsWith('.png')) return 'image/png';
  if (name.endsWith('.gif')) return 'image/gif';
  if (name.endsWith('.webp')) return 'image/webp';
  if (name.endsWith('.heic')) return 'image/heic';
  if (name.endsWith('.jpg') || name.endsWith('.jpeg')) return 'image/jpeg';
  return 'application/octet-stream';
}

export function extensionFor(mime: string, fallbackName = ''): string {
  const map: Record<string, string> = {
    'image/png': 'png',
    'image/gif': 'gif',
    'image/webp': 'webp',
    'image/heic': 'heic',
    'image/jpeg': 'jpg',
  };
  if (map[mime]) return map[mime];
  const nameExt = fallbackName.includes('.') ? fallbackName.split('.').pop() ?? '' : '';
  return nameExt.toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
}

async function readFileBytes(file: File): Promise<Uint8Array> {
  const buffer = await file.arrayBuffer();
  return new Uint8Array(buffer);
}

function toBase64(bytes: Uint8Array): string {
  // Chunked to stay well under the argument limit of String.fromCharCode.
  const CHUNK = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

/** Filesystem-backed store used on Android and iOS. */
class NativeMediaStore implements MediaStore {
  readonly kind = 'native' as const;

  private path(key: string): string {
    return `${MEDIA_DIR}/${key}`;
  }

  async putFile(key: string, file: File): Promise<MediaMeta> {
    const bytes = await readFileBytes(file);
    return this.putBytes(key, bytes, guessMime(file));
  }

  async putBytes(key: string, bytes: Uint8Array, mime: string): Promise<MediaMeta> {
    await Filesystem.writeFile({
      path: this.path(key),
      data: toBase64(bytes),
      directory: Directory.Data,
      recursive: true,
    });
    return { mime, byteSize: bytes.byteLength };
  }

  async resolve(key: string): Promise<string> {
    const { uri } = await Filesystem.getUri({ path: this.path(key), directory: Directory.Data });
    // Converts file:///data/... into a URL the Capacitor WebView may load.
    return Capacitor.convertFileSrc(uri);
  }

  async remove(key: string): Promise<void> {
    try {
      await Filesystem.deleteFile({ path: this.path(key), directory: Directory.Data });
    } catch {
      // Already gone - deletion is idempotent for our purposes.
    }
  }
}

const IDB_NAME = 'gonote-media';
const IDB_STORE = 'blobs';

function openMediaIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(IDB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(IDB_STORE)) {
        request.result.createObjectStore(IDB_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('media IndexedDB open failed'));
  });
}

/** Blob store for the browser (dev server, PWA). Also usable fully in-memory. */
class BlobMediaStore implements MediaStore {
  readonly kind: 'web' | 'memory';

  private readonly cache = new Map<string, string>();
  private readonly memory = new Map<string, Blob>();
  private readonly useIndexedDb: boolean;

  constructor(useIndexedDb: boolean) {
    this.kind = useIndexedDb ? 'web' : 'memory';
    this.useIndexedDb = useIndexedDb;
  }

  private async readBlob(key: string): Promise<Blob | null> {
    if (!this.useIndexedDb) return this.memory.get(key) ?? null;
    const db = await openMediaIdb();
    try {
      return await new Promise<Blob | null>((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const request = tx.objectStore(IDB_STORE).get(key);
        request.onsuccess = () => resolve((request.result as Blob | undefined) ?? null);
        request.onerror = () => reject(request.error ?? new Error('media read failed'));
      });
    } finally {
      db.close();
    }
  }

  private async writeBlob(key: string, blob: Blob): Promise<void> {
    if (!this.useIndexedDb) {
      this.memory.set(key, blob);
      return;
    }
    const db = await openMediaIdb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(blob, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('media write failed'));
      });
    } finally {
      db.close();
    }
  }

  async putFile(key: string, file: File): Promise<MediaMeta> {
    const mime = guessMime(file);
    const blob = file.type === mime ? file : new Blob([await file.arrayBuffer()], { type: mime });
    await this.writeBlob(key, blob);
    this.invalidate(key);
    return { mime, byteSize: blob.size };
  }

  async putBytes(key: string, bytes: Uint8Array, mime: string): Promise<MediaMeta> {
    const blob = new Blob([bytes as unknown as BlobPart], { type: mime });
    await this.writeBlob(key, blob);
    this.invalidate(key);
    return { mime, byteSize: blob.size };
  }

  async resolve(key: string): Promise<string> {
    const cached = this.cache.get(key);
    if (cached) return cached;
    const blob = await this.readBlob(key);
    if (!blob) return '';
    const url = URL.createObjectURL(blob);
    this.cache.set(key, url);
    return url;
  }

  async remove(key: string): Promise<void> {
    this.invalidate(key);
    if (!this.useIndexedDb) {
      this.memory.delete(key);
      return;
    }
    const db = await openMediaIdb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('media delete failed'));
      });
    } finally {
      db.close();
    }
  }

  private invalidate(key: string): void {
    const url = this.cache.get(key);
    if (url) {
      URL.revokeObjectURL(url);
      this.cache.delete(key);
    }
  }
}

export function createMediaStore(): MediaStore {
  if (Capacitor.isNativePlatform()) {
    return new NativeMediaStore();
  }
  const hasIndexedDb = typeof indexedDB !== 'undefined';
  return new BlobMediaStore(hasIndexedDb);
}

/** Build a stable, collision-free storage key. */
export function mediaKey(prefix: string, mime: string, nameHint = ''): string {
  const ext = extensionFor(mime, nameHint);
  const id = globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2);
  return `${prefix}/${id}.${ext}`;
}
