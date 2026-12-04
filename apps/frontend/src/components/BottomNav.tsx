import { Link, useLocation } from 'react-router-dom';
import { useI18n } from '../i18n/I18nContext';
import type { MessageKey } from '../i18n/messages';

/**
 * Bottom tab bar - the primary navigation on a phone.
 *
 * The desktop sidebar is `hidden` below `md`, so this is not an addition on top
 * of it: exactly one of the two exists at any breakpoint. It sits in normal flow
 * (`shrink-0` inside the column layout) instead of floating above the content,
 * which means no page needs extra bottom padding to stay reachable.
 */

const ITEMS: Array<{ to: string; icon: string; label: MessageKey }> = [
  { to: '/ledger', icon: 'account_balance_wallet', label: 'nav.ledger' },
  { to: '/dashboard', icon: 'home', label: 'nav.home' },
  { to: '/folders', icon: 'folder', label: 'nav.folders' },
  { to: '/settings', icon: 'settings', label: 'nav.settings' },
];

const BottomNav = () => {
  const location = useLocation();
  const { t } = useI18n();
  const isActive = (path: string) =>
    location.pathname === path || location.pathname.startsWith(`${path}/`);

  return (
    <nav
      aria-label={t('nav.primary')}
      className="md:hidden relative z-30 shrink-0 border-t border-purple-200/60 dark:border-white/10 bg-white/80 dark:bg-[#191438]/85 backdrop-blur-xl pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="flex items-stretch">
        {ITEMS.map((item) => {
          const active = isActive(item.to);
          return (
            <li key={item.to} className="flex-1">
              <Link
                to={item.to}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 py-2.5 min-h-[3.25rem] transition-colors ${
                  active ? 'text-primary' : 'text-gray-500 dark:text-gray-400'
                }`}
              >
                <span className={`material-symbols-outlined text-[22px] ${active ? 'fill-1' : ''}`}>
                  {item.icon}
                </span>
                <span className="text-[10px] font-medium leading-none">{t(item.label)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
};

export default BottomNav;
