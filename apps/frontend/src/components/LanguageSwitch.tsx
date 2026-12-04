import { useI18n } from '../i18n/I18nContext';

/**
 * Single-click compact language toggle (中文 <-> EN).
 */
export default function LanguageSwitch({ compact = false }: { compact?: boolean }) {
  const { locale, setLocale } = useI18n();
  const isZh = locale === 'zh';

  return (
    <button
      type="button"
      onClick={() => setLocale(isZh ? 'en' : 'zh')}
      aria-label={isZh ? 'Switch to English' : '切换为中文'}
      className={`inline-flex items-center gap-1.5 rounded-xl border border-purple-200/70 dark:border-white/15 bg-white/80 dark:bg-[#241E4E]/90 font-semibold text-gray-800 dark:text-white hover:border-primary transition-colors cursor-pointer ${
        compact ? 'px-2.5 py-1 text-xs' : 'px-3.5 py-2 text-xs'
      }`}
    >
      <span className="material-symbols-outlined text-[16px] text-primary">translate</span>
      <span>{isZh ? '中文 → EN' : 'EN → 中文'}</span>
    </button>
  );
}
