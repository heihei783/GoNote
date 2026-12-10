import { useState, useRef, useEffect } from 'react';
import { useNotifications, type Notification } from '../context/NotificationContext';
import { useI18n } from '../i18n/I18nContext';
import { useTheme } from '../lib/theme';
import {
    fetchCurrentWeather,
    getWeatherGreeting,
    readCachedWeather,
    type WeatherSnapshot,
} from '../lib/weather';
import { WeatherIcon } from './ui/WeatherIcon';

const Header = () => {
    const { t, relativeTime } = useI18n();
    const { theme, toggleTheme } = useTheme();
    const { notifications, unreadCount, markAsRead, markAllAsRead, clearAll } = useNotifications();
    const [showNotifications, setShowNotifications] = useState(false);
    const [showWeather, setShowWeather] = useState(false);
    const [loadingWeather, setLoadingWeather] = useState(false);
    const [weather, setWeather] = useState<WeatherSnapshot | null>(() => readCachedWeather());
    const notifRef = useRef<HTMLDivElement>(null);
    const weatherRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        let cancelled = false;
        void fetchCurrentWeather()
            .then((w) => {
                if (!cancelled) setWeather(w);
            })
            .catch(() => undefined);
        return () => {
            cancelled = true;
        };
    }, []);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
                setShowNotifications(false);
            }
            if (weatherRef.current && !weatherRef.current.contains(event.target as Node)) {
                setShowWeather(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleRefreshWeather = async () => {
        if (loadingWeather) return;
        setLoadingWeather(true);
        try {
            const w = await fetchCurrentWeather(true);
            setWeather(w);
        } catch {
            // keep previous weather if offline
        } finally {
            setLoadingWeather(false);
        }
    };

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
                <div className="relative" ref={weatherRef}>
                    <button
                        type="button"
                        aria-label="查看当前天气与问候"
                        onClick={() => {
                            setShowWeather((v) => !v);
                            setShowNotifications(false);
                            if (!weather) void handleRefreshWeather();
                        }}
                        className="inline-flex items-center gap-1 rounded-full border border-pink-200/70 dark:border-white/10 bg-white/75 dark:bg-white/5 hover:bg-white dark:hover:bg-white/10 px-2.5 py-1 text-xs font-medium text-gray-700 dark:text-gray-200 shadow-xs transition-colors cursor-pointer"
                    >
                        {weather ? (
                            <>
                                <WeatherIcon kind={weather.kind} size={16} />
                                <span>{weather.temperatureC}°C</span>
                                <span className="hidden sm:inline text-[11px] opacity-75">{weather.city}</span>
                            </>
                        ) : (
                            <>
                                <span className="material-symbols-outlined text-[15px] text-sky-500">
                                    {loadingWeather ? 'progress_activity' : 'partly_cloudy_day'}
                                </span>
                                <span className="text-[11px]">天气</span>
                            </>
                        )}
                    </button>

                    {showWeather && (
                        <div className="absolute top-full right-0 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-pink-200/70 dark:border-border-dark bg-white/95 dark:bg-[#1E1940]/95 backdrop-blur-xl p-4 shadow-xl z-50 space-y-3">
                            {weather ? (
                                <>
                                    <div className="flex items-center justify-between gap-3">
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sky-50 dark:bg-sky-900/30 border border-sky-200/60 dark:border-sky-400/20">
                                                <WeatherIcon kind={weather.kind} size={30} />
                                            </div>
                                            <div className="min-w-0">
                                                <div className="flex items-baseline gap-1.5">
                                                    <span className="text-lg font-bold text-gray-900 dark:text-white">
                                                        {weather.temperatureC}°C
                                                    </span>
                                                    <span className="text-xs font-medium text-sky-600 dark:text-sky-300">
                                                        {weather.conditionText}
                                                    </span>
                                                </div>
                                                <div className="flex items-center gap-1 text-[11px] text-gray-500 dark:text-gray-400 truncate">
                                                    <span className="material-symbols-outlined text-[13px] text-rose-400">
                                                        location_on
                                                    </span>
                                                    <span className="truncate">{weather.city}</span>
                                                </div>
                                            </div>
                                        </div>

                                        <button
                                            type="button"
                                            onClick={() => void handleRefreshWeather()}
                                            disabled={loadingWeather}
                                            title="刷新定位与天气"
                                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-border-light dark:border-white/15 text-gray-500 hover:text-primary disabled:opacity-40 cursor-pointer"
                                        >
                                            <span
                                                className={`material-symbols-outlined text-[16px] ${
                                                    loadingWeather ? 'animate-spin' : ''
                                                }`}
                                            >
                                                refresh
                                            </span>
                                        </button>
                                    </div>

                                    <div className="rounded-xl bg-gradient-to-r from-pink-50/90 via-purple-50/80 to-sky-50/90 dark:from-white/5 dark:to-white/10 px-3 py-2.5 text-xs leading-relaxed text-gray-700 dark:text-gray-200">
                                        {getWeatherGreeting(weather.kind, weather.temperatureC)}
                                    </div>
                                </>
                            ) : (
                                <div className="py-3 text-center space-y-2">
                                    <p className="text-xs text-gray-500 dark:text-gray-400">
                                        {loadingWeather ? '正在获取当前位置与天气...' : '暂未获取到天气信息'}
                                    </p>
                                    <button
                                        type="button"
                                        onClick={() => void handleRefreshWeather()}
                                        disabled={loadingWeather}
                                        className="rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary/90 cursor-pointer"
                                    >
                                        重新获取
                                    </button>
                                </div>
                            )}
                        </div>
                    )}
                </div>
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
