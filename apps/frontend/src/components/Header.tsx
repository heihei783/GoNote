import { useState, useRef, useEffect } from 'react';
import { useNotifications, type Notification } from '../context/NotificationContext';
import { useI18n } from '../i18n/I18nContext';
import { useTheme } from '../lib/theme';

const Header = () => {
    const { t, relativeTime } = useI18n();
    const { theme, toggleTheme } = useTheme();
    const { notifications, unreadCount, markAsRead, markAllAsRead, clearAll } = useNotifications();
    const [showNotifications, setShowNotifications] = useState(false);
    const notifRef = useRef<HTMLDivElement>(null);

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
        <header className="relative z-30 flex shrink-0 items-center justify-between gap-3 border-b border-purple-200/60 dark:border-white/10 bg-white/75 dark:bg-[#191438]/75 px-4 pb-2.5 pt-[max(env(safe-area-inset-top),0.75rem)] md:h-14 md:px-8 md:py-0 backdrop-blur-xl">
            <div className="flex items-center gap-2.5">
                <img
                    src="/app-icon.png"
                    alt="随手记账"
                    className="h-7 w-7 rounded-xl object-cover shadow-sm md:hidden"
                />
                <span className="text-base font-bold tracking-tight text-gray-900 dark:text-white md:hidden">
                    {t('header.appName')}
                </span>
                <span className="hidden md:inline text-xs text-gray-500 dark:text-gray-400">
                    {t('header.tagline')}
                </span>
            </div>

            {/* Right Actions */}
            <div className="flex items-center gap-1.5 shrink-0">
                <button
                    type="button"
                    aria-label={theme === 'dark' ? '切换为白天模式' : '切换为夜间模式'}
                    title={theme === 'dark' ? '切换为白天模式' : '切换为夜间模式'}
                    onClick={(e) => toggleTheme(e)}
                    className="flex h-9 w-9 items-center justify-center rounded-full text-amber-500 dark:text-amber-300 hover:bg-purple-100/70 dark:hover:bg-white/10 transition-colors cursor-pointer"
                >
                    <span className="material-symbols-outlined text-[20px]">
                        {theme === 'dark' ? 'light_mode' : 'dark_mode'}
                    </span>
                </button>
                <div className="relative" ref={notifRef}>
                    <button
                        type="button"
                        aria-label={t('header.notifications')}
                        onClick={() => setShowNotifications(!showNotifications)}
                        className="relative flex h-9 w-9 items-center justify-center rounded-full text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-white/5 cursor-pointer"
                    >
                        <span className="material-symbols-outlined text-[20px]">notifications</span>
                        {unreadCount > 0 && (
                            <span className="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white">
                                {unreadCount > 9 ? '9+' : unreadCount}
                            </span>
                        )}
                    </button>

                    {showNotifications && (
                        <div className="absolute top-full right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] bg-white dark:bg-card-dark rounded-xl border border-border-light dark:border-border-dark shadow-xl z-50">
                            <div className="flex items-center justify-between px-4 py-3 border-b border-border-light dark:border-border-dark">
                                <h3 className="font-semibold text-gray-900 dark:text-white">{t('header.notifications')}</h3>
                                <div className="flex gap-2">
                                    {unreadCount > 0 && (
                                        <button type="button" onClick={markAllAsRead} className="text-xs text-primary hover:underline cursor-pointer">
                                            {t('header.markAllRead')}
                                        </button>
                                    )}
                                    {notifications.length > 0 && (
                                        <button type="button" onClick={clearAll} className="text-xs text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 cursor-pointer">
                                            {t('header.clear')}
                                        </button>
                                    )}
                                </div>
                            </div>
                            <div className="max-h-80 overflow-y-auto">
                                {notifications.length === 0 ? (
                                    <div className="px-4 py-8 text-center text-gray-500 dark:text-gray-400">
                                        <span className="material-symbols-outlined text-[32px] mb-2">notifications_off</span>
                                        <p className="text-sm">{t('header.noNotifications')}</p>
                                    </div>
                                ) : (
                                    notifications.map(notif => (
                                        <div
                                            key={notif.id}
                                            onClick={() => markAsRead(notif.id)}
                                            className={`flex items-start gap-3 px-4 py-3 border-b border-border-light dark:border-border-dark last:border-0 cursor-pointer hover:bg-gray-50 dark:hover:bg-white/5 ${!notif.read ? 'bg-primary/5' : ''}`}
                                        >
                                            <span className={`material-symbols-outlined text-[20px] mt-0.5 ${getNotificationColor(notif.type)}`}>
                                                {getNotificationIcon(notif.type)}
                                            </span>
                                            <div className="flex-1 min-w-0">
                                                <p className="text-sm text-gray-900 dark:text-white">{notif.message}</p>
                                                <p className="text-xs text-gray-400 mt-1">{relativeTime(notif.timestamp)}</p>
                                            </div>
                                            {!notif.read && (
                                                <span className="w-2 h-2 rounded-full bg-primary mt-2"></span>
                                            )}
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </header>
    );
};

export default Header;
