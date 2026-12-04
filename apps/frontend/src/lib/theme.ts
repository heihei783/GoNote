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

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: AppTheme = prev === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem(THEME_KEY, next);
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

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
