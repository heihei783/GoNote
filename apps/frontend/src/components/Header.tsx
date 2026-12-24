import { useState, useRef, useEffect } from 'react';
import { useNotifications, type Notification } from '../context/NotificationContext';
import { useI18n } from '../i18n/I18nContext';
import { useTheme } from '../lib/theme';
import { GlobalSearchModal } from './ui/GlobalSearchModal';
import { hapticLight } from '../lib/haptics';
import { useBackHandler } from '../lib/backStack';

const Header = () => {
    const { t, relativeTime } = useI18n();
    const { theme, toggleTheme } = useTheme();
    const { notifications, unreadCount, markAsRead, markAllAsRead, clearAll } = useNotifications();
    const [showNotifications, setShowNotifications] = useState(false);
    const [showSearch, setShowSearch] = useState(false);
    const notifRef = useRef<HTMLDivElement>(null);

    useBackHandler(showNotifications, () => setShowNotifications(false));

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
                setShowNotifications(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const getNotificationIcon = (type: Notification['type']) => {
        switch (type) {
            case 'success': return 'check_circle';
            case 'error': return 'error';
            default: return 'info';
        }
    };

    const getNotificationColor = (type: Notification['type']) => {
        switch (type) {
            case 'success': return 'text-green-500';
            case 'error': return 'text-red-500';
            default: return 'text-blue-500';
        }
    };

    return (
        <>
            <header className="relative z-30 mx-3 mt-[max(env(safe-area-inset-top),0.55rem)] mb-1 flex shrink-0 items-center justify-between gap-2 rounded-full liquid-glass-panel px-3.5 py-2 md:mx-6 md:mt-3 md:px-5">
                <div className="flex items-center gap-2 min-w-0">
                    <img
                        src="/app-icon.png"
                        alt="GoNote"
                        className="h-7 w-7 shrink-0 rounded-full object-cover shadow-sm md:hidden"
                    />
                    <span className="text-sm sm:text-base font-bold tracking-tight text-gray-900 dark:text-white truncate md:hidden">
                        {t('header.appName')}
                    </span>
                    <span className="hidden md:inline text-xs text-gray-500 dark:text-gray-300 truncate">
                        {t('header.tagline')}
                    </span>
                </div>

                {/* Minimal 3-icon right toolbar: Search · Theme · Notifications */}
                <div className="flex items-center gap-1 shrink-0">
                    <button
                        type="button"
                        aria-label="全局搜索"
                        title="全局搜索"
                        onClick={() => {
                            hapticLight();
                            setShowSearch(true);
                            setShowNotifications(false);
                        }}
                        className="flex h-8 w-8 items-center justify-center rounded-full text-gray-600 dark:text-gray-200 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                    >
                        <span className="material-symbols-outlined text-[19px]">search</span>
                    </button>
                    <button
                        type="button"
                        aria-label={theme === 'dark' ? '切换为白天模式' : '切换为夜间模式'}
                        title={theme === 'dark' ? '切换为白天模式' : '切换为夜间模式'}
                        onClick={(e) => {
                            hapticLight();
                            toggleTheme(e);
                        }}
                        className="flex h-8 w-8 items-center justify-center rounded-full text-amber-500 dark:text-amber-300 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                    >
                        <span className="material-symbols-outlined text-[19px]">
                            {theme === 'dark' ? 'light_mode' : 'dark_mode'}
                        </span>
                    </button>
                    <div className="relative" ref={notifRef}>
                        <button
                            type="button"
                            aria-label={t('header.notifications')}
                            onClick={() => {
                                hapticLight();
                                setShowNotifications((v) => !v);
                            }}
                            className="relative flex h-8 w-8 items-center justify-center rounded-full text-gray-600 dark:text-gray-200 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                        >
                            <span className="material-symbols-outlined text-[19px]">notifications</span>
                            {unreadCount > 0 && (
                                <span className="absolute top-0.5 right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white">
                                    {unreadCount > 9 ? '9+' : unreadCount}
                                </span>
                            )}
                        </button>

                        {showNotifications && (
                            <div className="liquid-glass-panel liquid-spring-in absolute top-full right-0 mt-2 w-72 sm:w-80 rounded-3xl z-50 overflow-hidden">
                                <div className="p-3.5 border-b border-black/8 dark:border-white/10 flex items-center justify-between">
                                    <h3 className="font-semibold text-sm text-gray-900 dark:text-white">{t('header.notifications')}</h3>
                                    {notifications.length > 0 && (
                                        <div className="flex gap-2">
                                            <button
                                                type="button"
                                                onClick={markAllAsRead}
                                                className="text-xs text-primary hover:underline cursor-pointer"
                                            >
                                                {t('header.markAllRead')}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={clearAll}
                                                className="text-xs text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer"
                                            >
                                                {t('header.clear')}
                                            </button>
                                        </div>
                                    )}
                                </div>
                                <div className="max-h-72 overflow-y-auto">
                                    {notifications.length === 0 ? (
                                        <div className="p-6 text-center text-gray-400">
                                            <span className="material-symbols-outlined text-[30px] mb-1 block">notifications_off</span>
                                            <p className="text-xs">{t('header.noNotifications')}</p>
                                        </div>
                                    ) : (
                                        notifications.map((notif) => (
                                            <div
                                                key={notif.id}
                                                onClick={() => markAsRead(notif.id)}
                                                className={`p-3 border-b border-black/5 dark:border-white/8 last:border-b-0 flex items-start gap-2.5 cursor-pointer hover:bg-black/[0.03] dark:hover:bg-white/5 ${
                                                    !notif.read ? 'bg-primary/5' : ''
                                                }`}
                                            >
                                                <span className={`material-symbols-outlined text-[18px] mt-0.5 ${getNotificationColor(notif.type)}`}>
                                                    {getNotificationIcon(notif.type)}
                                                </span>
                                                <div className="flex-1 min-w-0">
                                                    <p className="text-xs text-gray-900 dark:text-white">{notif.message}</p>
                                                    <p className="text-[10px] text-gray-400 mt-0.5">{relativeTime(notif.timestamp)}</p>
                                                </div>
                                            </div>
                                        ))
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </header>
            <GlobalSearchModal open={showSearch} onClose={() => setShowSearch(false)} />
        </>
    );
};

export default Header;
