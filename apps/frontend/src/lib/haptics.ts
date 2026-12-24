import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

function webVibrate(pattern: number | number[]): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // ignore unsupported environments
  }
}

export function hapticLight(): void {
  if (Capacitor.isNativePlatform()) {
    void Haptics.impact({ style: ImpactStyle.Light }).catch(() => undefined);
    return;
  }
  webVibrate(10);
}

export function hapticMedium(): void {
  if (Capacitor.isNativePlatform()) {
    void Haptics.impact({ style: ImpactStyle.Medium }).catch(() => undefined);
    return;
  }
  webVibrate(18);
}

export function hapticSuccess(): void {
  if (Capacitor.isNativePlatform()) {
    void Haptics.notification({ type: NotificationType.Success }).catch(() => undefined);
    return;
  }
  webVibrate([12, 30, 14]);
}

export function hapticWarning(): void {
  if (Capacitor.isNativePlatform()) {
    void Haptics.notification({ type: NotificationType.Warning }).catch(() => undefined);
    return;
  }
  webVibrate([20, 40, 20]);
}
