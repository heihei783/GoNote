import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { ERROR_MESSAGE_KEYS, LOCALE_META, messages, type Locale, type MessageKey } from './messages';

/**
 * Tiny, dependency-free i18n layer.
 *
 * A `messages` table plus a context is enough for a two-language app, and it
 * keeps the bundle free of an i18next-sized runtime. Anything locale-sensitive
 * (dates, plurals, relative time) goes through this context too, so a switch
 * re-renders every consumer at once.
 */

const STORAGE_KEY = 'gonote.locale';

export interface I18nValue {
  locale: Locale;
  /** BCP-47 tag for `Intl` / `toLocaleString` ('en-US' | 'zh-CN'). */
  tag: string;
  setLocale: (locale: Locale) => void;
  t: (key: MessageKey, params?: Record<string, string | number>) => string;
  formatDate: (value: string | Date, options?: Intl.DateTimeFormatOptions) => string;
  /** "Just now" / "3h ago" / "Yesterday" / "4d ago" / absolute date. */
  relativeTime: (value: string | Date) => string;
  noteCount: (count: number) => string;
  /** Translate a thrown error (data layer throws English) into the UI language. */
  errorText: (error: unknown) => string;
}

const I18nContext = createContext<I18nValue | undefined>(undefined);

function detectLocale(): Locale {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === 'en' || stored === 'zh') return stored;
  } catch {
    // Storage can be unavailable (private mode); fall through to default.
  }
  return 'zh';
}

function interpolate(template: string, params?: Record<string, string | number>): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match,
  );
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => detectLocale());

  const tag = useMemo(
    () => LOCALE_META.find((meta) => meta.id === locale)?.tag ?? 'en-US',
    [locale],
  );

  useEffect(() => {
    // Helps the on-screen keyboard, hyphenation and screen readers.
    document.documentElement.lang = tag;
    // Also localise the browser tab / WebView title.
    document.title = messages[locale]['app.documentTitle'];
    try {
      localStorage.setItem(STORAGE_KEY, locale);
    } catch {
      // Non-fatal: the choice simply will not survive a restart.
    }
  }, [locale, tag]);

  const t = useCallback(
    (key: MessageKey, params?: Record<string, string | number>) =>
      interpolate(messages[locale][key] ?? key, params),
    [locale],
  );

  const formatDate = useCallback(
    (value: string | Date, options: Intl.DateTimeFormatOptions = {}) => {
      const date = value instanceof Date ? value : new Date(value);
      if (Number.isNaN(date.getTime())) return '';
      return new Intl.DateTimeFormat(tag, options).format(date);
    },
    [tag],
  );

  const relativeTime = useCallback(
    (value: string | Date) => {
      const date = value instanceof Date ? value : new Date(value);
      const diffMs = Date.now() - date.getTime();
      if (Number.isNaN(diffMs)) return '';

      const hours = Math.floor(diffMs / 3_600_000);
      if (hours < 1) return t('time.justNow');
      if (hours < 24) return t('time.hoursAgo', { count: hours });

      const days = Math.floor(diffMs / 86_400_000);
      if (days === 1) return t('time.yesterday');
      if (days < 7) return t('time.daysAgo', { count: days });

      return formatDate(date, { month: 'short', day: 'numeric', year: 'numeric' });
    },
    [formatDate, t],
  );

  const noteCount = useCallback(
    (count: number) =>
      count === 1 ? t('common.noteCountOne') : t('common.noteCountMany', { count }),
    [t],
  );

  const errorText = useCallback(
    (error: unknown) => {
      const message =
        error instanceof Error ? error.message : typeof error === 'string' ? error : '';
      const key = message ? ERROR_MESSAGE_KEYS[message] : undefined;
      if (key) return t(key);
      return message || t('errors.generic');
    },
    [t],
  );

  const setLocale = useCallback((next: Locale) => setLocaleState(next), []);

  const value = useMemo<I18nValue>(
    () => ({
      locale,
      tag,
      setLocale,
      t,
      formatDate,
      relativeTime,
      noteCount,
      errorText,
    }),
    [locale, tag, setLocale, t, formatDate, relativeTime, noteCount, errorText],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useI18n(): I18nValue {
  const context = useContext(I18nContext);
  if (!context) throw new Error('useI18n must be used within an I18nProvider');
  return context;
}

export type { Locale, MessageKey };
export { LOCALE_META };
