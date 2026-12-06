import { useCallback, useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';

export type AppTheme = 'dark' | 'light';

const THEME_KEY = 'gonote.theme';

export function readTheme(): AppTheme {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore
  }
  return 'dark';
}

export function applyThemeToDom(theme: AppTheme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.remove('dark', 'light');
  root.classList.add(theme);
  root.setAttribute('data-theme', theme);

  if (Capacitor.isNativePlatform()) {
    void import('@capacitor/status-bar')
      .then(async ({ StatusBar, Style }) => {
        await StatusBar.setStyle({ style: theme === 'dark' ? Style.Dark : Style.Light });
        if (Capacitor.getPlatform() === 'android') {
          await StatusBar.setBackgroundColor({
            color: theme === 'dark' ? '#161130' : '#E0F2FE',
          });
        }
      })
      .catch(() => undefined);
  }
}

export function useTheme() {
  const [theme, setTheme] = useState<AppTheme>(() => readTheme());

  useEffect(() => {
    applyThemeToDom(theme);
  }, [theme]);

  const toggleTheme = useCallback((origin?: { clientX?: number; clientY?: number }) => {
    const next: AppTheme = theme === 'dark' ? 'light' : 'dark';
    const commit = () => {
      try {
        localStorage.setItem(THEME_KEY, next);
      } catch {
        // ignore
      }
      applyThemeToDom(next);
      setTheme(next);
    };

    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => { ready: Promise<void> };
    };
    if (typeof doc.startViewTransition !== 'function') {
      commit();
      return;
    }

    const x =
      typeof origin?.clientX === 'number' && origin.clientX > 0
        ? origin.clientX
        : window.innerWidth - 56;
    const y =
      typeof origin?.clientY === 'number' && origin.clientY > 0
        ? origin.clientY
        : 28;
    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y),
    );

    const transition = doc.startViewTransition(() => {
      commit();
    });

    void transition.ready
      .then(() => {
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${endRadius}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: 680,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            pseudoElement: '::view-transition-new(root)',
          },
        );
      })
      .catch(() => undefined);
  }, [theme]);

  const setAppTheme = useCallback((next: AppTheme) => {
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // ignore
    }
    setTheme(next);
  }, []);

  return { theme, toggleTheme, setAppTheme };
}
