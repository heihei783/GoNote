import { Capacitor } from '@capacitor/core';
import toast from 'react-hot-toast';
import { parseImportedBillsAsync } from '../lib/import';
import { localLedgerService } from '../services/local/ledgerService';
import { consumeTopBackHandler } from '../lib/backStack';
import { hapticLight } from '../lib/haptics';

const ROOT_TABS = new Set(['/', '/ledger', '/dashboard', '/folders', '/settings']);
let lastRootBackTs = 0;

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function handleIncomingFileUrl(url: string): Promise<void> {
  if (!url || (!url.startsWith('content://') && !url.startsWith('file://'))) return;
  try {
    const { Filesystem } = await import('@capacitor/filesystem');
    const result = await Filesystem.readFile({ path: url });
    const bytes =
      typeof result.data === 'string'
        ? base64ToUint8Array(result.data)
        : new Uint8Array(await result.data.arrayBuffer());
    const items = await parseImportedBillsAsync(url, bytes);
    if (items.length === 0) {
      toast.error('未在打开的文件中识别到有效账单');
      return;
    }
    const count = await localLedgerService.importTransactions(items);
    toast.success(`已从外部文件导入 ${count} 条账单`);
    window.dispatchEvent(new Event('gonote:ledger-updated'));
  } catch (err) {
    console.warn('[gonote] failed to import opened file:', err);
    toast.error('读取外部账单文件失败');
  }
}

/**
 * Native shell wiring.
 *
 * No-ops on the web build. Configures status bar, keyboard resize, Android
 * hardware back button, and "Open With" file import for CSV/JSON/TXT bills.
 */
export async function initNativeShell(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;

  try {
    const { StatusBar, Style } = await import('@capacitor/status-bar');
    await StatusBar.setStyle({ style: Style.Dark });
    if (Capacitor.getPlatform() === 'android') {
      await StatusBar.setBackgroundColor({ color: '#161130' });
      await StatusBar.setOverlaysWebView({ overlay: false });
    }
  } catch (error) {
    console.warn('[gonote] status bar not configured:', error);
  }

  try {
    const { Keyboard, KeyboardResize } = await import('@capacitor/keyboard');
    await Keyboard.setResizeMode({ mode: KeyboardResize.Native });
  } catch (error) {
    console.warn('[gonote] keyboard resize not configured:', error);
  }

  try {
    const { App } = await import('@capacitor/app');
    await App.addListener('backButton', ({ canGoBack }) => {
      // 1. Always close the topmost open modal/overlay/drawer first
      if (consumeTopBackHandler()) {
        hapticLight();
        return;
      }

      // 2. If on a sub-page (/create, /notes/:id, /ai, etc.), navigate back
      const currentPath = window.location.pathname;
      if (!ROOT_TABS.has(currentPath) && canGoBack) {
        window.history.back();
        return;
      }

      // 3. On root tabs, double-back within 2 seconds to exit app safely
      const now = Date.now();
      if (now - lastRootBackTs < 2000) {
        void App.exitApp();
        return;
      }
      lastRootBackTs = now;
      hapticLight();
      toast('再按一次返回键退出 GoNote', { duration: 1800 });
    });

    await App.addListener('appUrlOpen', ({ url }) => {
      void handleIncomingFileUrl(url);
    });

    const launch = await App.getLaunchUrl();
    if (launch?.url) {
      void handleIncomingFileUrl(launch.url);
    }
  } catch (error) {
    console.warn('[gonote] app listeners not installed:', error);
  }
}
