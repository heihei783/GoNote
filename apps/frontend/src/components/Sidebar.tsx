import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useI18n } from '../i18n/I18nContext';
import type { MessageKey } from '../i18n/messages';

interface NavItem {
  to: string;
  icon: string;
  label: MessageKey;
}

const ITEMS: NavItem[] = [
  { to: '/ledger', icon: 'account_balance_wallet', label: 'nav.ledger' },
  { to: '/dashboard', icon: 'home', label: 'nav.home' },
  { to: '/pinned', icon: 'push_pin', label: 'nav.pinned' },
  { to: '/folders', icon: 'folder', label: 'nav.folders' },
  { to: '/tags', icon: 'label', label: 'nav.tags' },
  { to: '/settings', icon: 'settings', label: 'nav.settings' },
];

const COLLAPSE_KEY = 'gonote.sidebar.collapsed';

const Sidebar = () => {
  const location = useLocation();
  const { t } = useI18n();
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(COLLAPSE_KEY) === '1';
    } catch {
      return false;
    }
  });

  const isActive = (path: string) =>
    location.pathname === path || location.pathname.startsWith(path + '/');

  const toggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(COLLAPSE_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  return (
    <aside
      className={`hidden md:flex flex-col justify-between border-r border-border-light dark:border-border-dark bg-card-light dark:bg-card-dark shrink-0 transition-all duration-200 ${
        collapsed ? 'w-[72px]' : 'w-60'
      }`}
    >
      <div className="flex flex-col">
        <div
          className={`flex items-center py-5 ${
            collapsed ? 'justify-center px-2' : 'justify-between px-5'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/app-icon.png"
              alt="随手记账"
              className="h-8 w-8 shrink-0 rounded-xl object-cover shadow-sm"
            />
            {!collapsed && (
              <h1 className="text-lg font-bold tracking-tight text-gray-900 dark:text-white truncate">
                {t('header.appName')}
              </h1>
            )}
          </div>

          {!collapsed && (
            <button
              type="button"
              onClick={toggleCollapse}
              title="收起侧边栏"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-white/5 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">chevron_left</span>
            </button>
          )}
        </div>

        {collapsed && (
          <button
            type="button"
            onClick={toggleCollapse}
            title="展开侧边栏"
            className="mx-auto mb-2 flex h-7 w-7 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-white/5 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">chevron_right</span>
          </button>
        )}

        <nav className="flex flex-col gap-1 px-3 mt-1">
          {ITEMS.map((item) => {
            const active = isActive(item.to);
            return (
              <Link
                key={item.to}
                title={collapsed ? t(item.label) : undefined}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors ${
                  collapsed ? 'justify-center' : ''
                } ${
                  active
                    ? 'bg-primary/10 text-primary'
                    : 'text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-white/5'
                }`}
                to={item.to}
              >
                <span className={`material-symbols-outlined text-[22px] shrink-0 ${active ? 'fill-1' : ''}`}>
                  {item.icon}
                </span>
                {!collapsed && <span className="text-sm font-medium truncate">{t(item.label)}</span>}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className={`p-4 border-t border-border-light dark:border-border-dark text-xs text-gray-400 ${collapsed ? 'text-center' : ''}`}>
        {collapsed ? '本地' : '本地开源 · 隐私优先'}
      </div>
    </aside>
  );
};

export default Sidebar;
