import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useI18n } from '../i18n/I18nContext';
import type { MessageKey } from '../i18n/messages';
import { LiquidGlassTabBar, type LiquidGlassTabItem } from './ui/liquid-glass-tab-bar';

const WalletIcon = () => (
  <svg viewBox="0 0 24 24" className="h-[21px] w-[21px]" fill="currentColor" aria-hidden="true">
    <path d="M4.5 6.25A2.75 2.75 0 0 1 7.25 3.5h9.5A2.75 2.75 0 0 1 19.5 6.25v1.08a2.75 2.75 0 0 1 1.75 2.56v7.86a2.75 2.75 0 0 1-2.75 2.75H5.5a2.75 2.75 0 0 1-2.75-2.75V8.75A2.5 2.5 0 0 1 4.5 6.38V6.25Zm1.75 0c0 .41.34.75.75.75h11V6.25a1.25 1.25 0 0 0-1.25-1.25h-9.5A1.25 1.25 0 0 0 6.25 6.25Zm9.5 6.5a1.25 1.25 0 1 0 0 2.5h2.75v-2.5h-2.75Z" />
  </svg>
);

const HomeIcon = () => (
  <svg viewBox="0 0 24 24" className="h-[21px] w-[21px]" fill="currentColor" aria-hidden="true">
    <path d="M11.18 3.22a1.3 1.3 0 0 1 1.64 0l7.4 6.18c.49.41.78 1.02.78 1.66v7.44A2.5 2.5 0 0 1 18.5 21h-3.75a1 1 0 0 1-1-1v-4.25a1.75 1.75 0 0 0-3.5 0V20a1 1 0 0 1-1 1H5.5A2.5 2.5 0 0 1 3 18.5v-7.44c0-.64.29-1.25.78-1.66l7.4-6.18Z" />
  </svg>
);

const FolderIcon = () => (
  <svg viewBox="0 0 24 24" className="h-[21px] w-[21px]" fill="currentColor" aria-hidden="true">
    <path d="M3.5 6.75A2.75 2.75 0 0 1 6.25 4h3.38c.66 0 1.29.27 1.74.75l1.05 1.12c.19.2.45.32.73.32h4.6A2.75 2.75 0 0 1 20.5 8.94v8.31A2.75 2.75 0 0 1 17.75 20H6.25a2.75 2.75 0 0 1-2.75-2.75V6.75Z" />
  </svg>
);

const SettingsIcon = () => (
  <svg viewBox="0 0 24 24" className="h-[21px] w-[21px]" fill="currentColor" aria-hidden="true">
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M10.45 2.8a1.65 1.65 0 0 1 3.1 0l.35 1.07a1.65 1.65 0 0 0 2.33.97l.99-.53a1.65 1.65 0 0 1 2.2 2.2l-.53.99a1.65 1.65 0 0 0 .97 2.33l1.07.35a1.65 1.65 0 0 1 0 3.1l-1.07.35a1.65 1.65 0 0 0-.97 2.33l.53.99a1.65 1.65 0 0 1-2.2 2.2l-.99-.53a1.65 1.65 0 0 0-2.33.97l-.35 1.07a1.65 1.65 0 0 1-3.1 0l-.35-1.07a1.65 1.65 0 0 0-2.33-.97l-.99.53a1.65 1.65 0 0 1-2.2-2.2l.53-.99a1.65 1.65 0 0 0-.97-2.33l-1.07-.35a1.65 1.65 0 0 1 0-3.1l1.07-.35a1.65 1.65 0 0 0 .97-2.33l-.53-.99a1.65 1.65 0 0 1 2.2-2.2l.99.53a1.65 1.65 0 0 0 2.33-.97l.35-1.07ZM12 9.15a2.85 2.85 0 1 0 0 5.7 2.85 2.85 0 0 0 0-5.7Z"
    />
  </svg>
);

const ROUTE_ITEMS: Array<{ to: string; label: MessageKey; icon: React.ReactNode }> = [
  { to: '/ledger', label: 'nav.ledger', icon: <WalletIcon /> },
  { to: '/dashboard', label: 'nav.home', icon: <HomeIcon /> },
  { to: '/folders', label: 'nav.folders', icon: <FolderIcon /> },
  { to: '/settings', label: 'nav.settings', icon: <SettingsIcon /> },
];

const BottomNav = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useI18n();

  const activeRoute =
    ROUTE_ITEMS.find(
      (item) => location.pathname === item.to || location.pathname.startsWith(`${item.to}/`),
    )?.to ?? '/dashboard';

  const tabItems: LiquidGlassTabItem[] = ROUTE_ITEMS.map((item) => ({
    id: item.to,
    label: t(item.label),
    icon: item.icon,
  }));

  return (
    <nav
      aria-label={t('nav.primary')}
      className="md:hidden relative z-30 shrink-0 px-3 pt-1.5 pb-[calc(env(safe-area-inset-bottom)+8px)] flex justify-center pointer-events-none"
    >
      <LiquidGlassTabBar
        items={tabItems}
        value={activeRoute}
        onChange={(to) => {
          if (location.pathname !== to) {
            navigate(to);
          }
        }}
        className="pointer-events-auto"
      />
    </nav>
  );
};

export default BottomNav;
