import { Capacitor } from '@capacitor/core';
import { SEED_DEMO } from './config';
import { createMediaStore, type MediaStore } from './media';
import { seedDemoVault } from './seed';
import { LocalVault } from './vault';

/**
 * Bootstrap for the on-device storage stack.
 *
 * Both the vault and the media store are process-wide singletons: one SQLite
 * connection, one attachment store. Bootstrapping is memoised through a single
 * promise so a burst of parallel screen loads cannot open the database twice.
 */

let vaultPromise: Promise<LocalVault> | null = null;
let mediaStore: MediaStore | null = null;

export function getMedia(): MediaStore {
  if (!mediaStore) mediaStore = createMediaStore();
  return mediaStore;
}

export function getVault(): Promise<LocalVault> {
  if (!vaultPromise) {
    vaultPromise = bootVault().catch((error: unknown) => {
      // Let the next call retry instead of caching a rejection forever.
      vaultPromise = null;
      throw error;
    });
  }
  return vaultPromise;
}

async function bootVault(): Promise<LocalVault> {
  // Both drivers are loaded on demand: the native build must never download the
  // sql.js WebAssembly payload, and the web build must never import the
  // Capacitor plugin it has no implementation for.
  const driver = Capacitor.isNativePlatform()
    ? await (await import('./drivers/native')).createNativeDriver()
    : await (await import('./drivers/wasm')).createWasmDriver();

  const vault = await LocalVault.open(driver);

  if (SEED_DEMO) {
    try {
      await seedDemoVault(vault);
    } catch (error) {
      // Demo content is a nicety; never block real usage on it.
      console.warn('[gonote] demo seed skipped:', error);
    }
  }

  return vault;
}

/** Used by tests and by the “reset local data” action in Settings. */
export async function closeVault(): Promise<void> {
  if (!vaultPromise) return;
  const vault = await vaultPromise.catch(() => null);
  vaultPromise = null;
  if (vault) await vault.close();
}
