import { useEffect, useState, useCallback, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { noteService } from '../services/noteService';
import { localLedgerService } from '../services/local/ledgerService';
import type { MonthlySummary, Note } from '../types';
import NoteCard from './NoteCard';
import { useI18n } from '../i18n/I18nContext';
import { useToast } from '../hooks/useToast';
import { formatCents } from '../lib/export';
import { cancelNoteReminder, listReminders, type NoteReminder } from '../lib/reminders';
import { fetchCurrentWeather, readCachedWeather, type WeatherSnapshot } from '../lib/weather';
import { WeatherIcon } from './ui/WeatherIcon';

function currentMonthKey(): string {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
}

function formatReminderTime(iso: string): { label: string; isToday: boolean; overdue: boolean } {
    const d = new Date(iso);
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const sameDay =
        d.getFullYear() === now.getFullYear() &&
        d.getMonth() === now.getMonth() &&
        d.getDate() === now.getDate();
    const timeStr = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    return {
        label: sameDay ? `今天 ${timeStr}` : `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${timeStr}`,
        isToday: sameDay,
        overdue: d.getTime() < now.getTime(),
    };
}

const Dashboard = () => {
    const navigate = useNavigate();
    const { t, relativeTime } = useI18n();
    const { showSuccess } = useToast();
    const [notes, setNotes] = useState<Note[]>([]);
    const [summary, setSummary] = useState<MonthlySummary | null>(null);
    const [reminders, setReminders] = useState<NoteReminder[]>(() => listReminders());
    const [weather, setWeather] = useState<WeatherSnapshot | null>(() => readCachedWeather());
    const [isLoading, setIsLoading] = useState(true);

    const loadData = useCallback(async () => {
        try {
            const [notesRes, ledgerSummary] = await Promise.all([
                noteService.getAll({ page_size: 20 }),
                localLedgerService.getMonthlySummary(currentMonthKey()),
            ]);
            setNotes(notesRes.notes || []);
            setSummary(ledgerSummary);
            setReminders(listReminders());
        } catch (error) {
            console.error('Failed to load today hub data:', error);
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        void loadData();
        let cancelled = false;
        void fetchCurrentWeather()
            .then((w) => {
                if (!cancelled) setWeather(w);
            })
            .catch(() => undefined);
        return () => {
            cancelled = true;
        };
    }, [loadData]);

    const handleCompleteReminder = async (noteId: string) => {
        await cancelNoteReminder(noteId);
        setReminders(listReminders());
        showSuccess('已完成该备忘提醒');
    };

    const getGreeting = () => {
        const hour = new Date().getHours();
        if (hour < 12) return t('dashboard.greetingMorning');
        if (hour < 17) return t('dashboard.greetingAfternoon');
        return t('dashboard.greetingEvening');
    };

    const todayDateLabel = useMemo(() => {
        const d = new Date();
        const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
        return `${d.getMonth() + 1}月${d.getDate()}日 · ${weekdays[d.getDay()]}`;
    }, []);

    const sortedReminders = useMemo(
        () =>
            [...reminders]
                .sort((a, b) => new Date(a.remindAt).getTime() - new Date(b.remindAt).getTime())
                .slice(0, 4),
        [reminders],
    );

    const spotlightNotes = useMemo(() => {
        const pinned = notes.filter((n) => n.is_pinned);
        const recent = notes.filter((n) => !n.is_pinned);
        return [...pinned, ...recent].slice(0, 4);
    }, [notes]);

    if (isLoading) {
        return (
            <div className="flex-1 flex items-center justify-center">
                <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary"></div>
            </div>
        );
    }

    return (
        <div className="flex-1 overflow-y-auto p-3 sm:p-5 md:p-6">
            <div className="mx-auto flex max-w-5xl flex-col gap-4 pb-6">
                {/* 1. Today Greeting + Live Weather Pill */}
                <div className="liquid-glass-panel liquid-spring-in rounded-3xl p-4 sm:p-5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                        <p className="text-[11px] font-mono tracking-wider text-primary/80 dark:text-purple-300/90 uppercase">
                            {todayDateLabel}
                        </p>
                        <h2 className="mt-0.5 text-lg sm:text-2xl font-bold tracking-tight text-gray-900 dark:text-white truncate">
                            {t('dashboard.greetingLine', { greeting: getGreeting(), name: t('dashboard.fallbackName') })}
                        </h2>
                        <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-300/80 truncate">
                            {weather ? `${weather.city} · ${weather.conditionText}，祝你今天顺顺利利` : t('dashboard.subtitle')}
                        </p>
                    </div>
                    {weather && (
                        <div className="frosted-squircle-light shrink-0 flex items-center gap-2 rounded-2xl px-3 py-2">
                            <WeatherIcon kind={weather.kind} size={26} />
                            <div className="text-right">
                                <div className="text-sm font-bold text-gray-900 dark:text-white leading-tight">
                                    {weather.temperatureC}°C
                                </div>
                                <div className="text-[10px] text-gray-500 dark:text-gray-300 truncate max-w-[72px]">
                                    {weather.conditionText}
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                {/* 2. Quick Dual Entry: Record Expense & Write Note */}
                <div className="grid grid-cols-2 gap-3 liquid-spring-in" style={{ animationDelay: '50ms' }}>
                    <button
                        type="button"
                        onClick={() => navigate('/ledger')}
                        className="tactile-card tactile-card-interactive group flex items-center gap-3 rounded-3xl p-3.5 sm:p-4 text-left cursor-pointer"
                    >
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-400 to-blue-600 text-white shadow-md transition-transform group-hover:scale-105">
                            <span className="material-symbols-outlined text-[22px]">account_balance_wallet</span>
                        </div>
                        <div className="min-w-0">
                            <div className="text-sm sm:text-base font-bold text-gray-900 dark:text-white truncate">记一笔账</div>
                            <div className="text-[11px] text-gray-500 dark:text-gray-400 truncate">记录收支流水</div>
                        </div>
                    </button>

                    <button
                        type="button"
                        onClick={() => navigate('/create')}
                        className="tactile-card tactile-card-interactive group flex items-center gap-3 rounded-3xl p-3.5 sm:p-4 text-left cursor-pointer"
                    >
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-400 to-indigo-600 text-white shadow-md transition-transform group-hover:scale-105">
                            <span className="material-symbols-outlined text-[22px]">edit_square</span>
                        </div>
                        <div className="min-w-0">
                            <div className="text-sm sm:text-base font-bold text-gray-900 dark:text-white truncate">写条新笔记</div>
                            <div className="text-[11px] text-gray-500 dark:text-gray-400 truncate">随手灵感与备忘</div>
                        </div>
                    </button>
                </div>

                {/* 3. Mini Monthly Ledger Overview Card (Nimbus Hero) */}
                {summary && (
                    <Link
                        to="/ledger"
                        className="nimbus-hero-card liquid-spring-in relative overflow-hidden rounded-3xl p-4 sm:p-5 text-white transition-transform active:scale-[0.985]"
                        style={{ animationDelay: '90ms' }}
                    >
                        <div className="relative z-10 flex items-center justify-between gap-2">
                            <div>
                                <span className="text-[11px] font-medium text-white/80">本月结余 ({summary.month})</span>
                                <div className="mt-0.5 text-2xl sm:text-3xl font-bold tracking-tight">
                                    ¥{formatCents(summary.net_cents)}
                                </div>
                            </div>
                            <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-3 py-1 text-xs font-medium backdrop-blur-md">
                                <span>{summary.tx_count} 笔流水</span>
                                <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
                            </span>
                        </div>
                        <div className="relative z-10 mt-3 grid grid-cols-2 gap-2.5 border-t border-white/20 pt-3 text-xs">
                            <div className="flex items-center justify-between rounded-2xl bg-white/12 px-3 py-2">
                                <span className="text-white/80">本月收入</span>
                                <span className="font-semibold text-cyan-200">+¥{formatCents(summary.total_income_cents)}</span>
                            </div>
                            <div className="flex items-center justify-between rounded-2xl bg-white/12 px-3 py-2">
                                <span className="text-white/80">本月支出</span>
                                <span className="font-semibold text-rose-200">-¥{formatCents(summary.total_expense_cents)}</span>
                            </div>
                        </div>
                    </Link>
                )}

                {/* 4. Today & Upcoming Memos / Reminders */}
                <section className="liquid-glass-panel liquid-spring-in rounded-3xl p-4 sm:p-5" style={{ animationDelay: '130ms' }}>
                    <div className="mb-3 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                            <span className="material-symbols-outlined text-amber-500 text-[20px]">alarm</span>
                            <h3 className="text-sm sm:text-base font-bold text-gray-900 dark:text-white">今日与近期备忘</h3>
                        </div>
                        <Link to="/create" className="text-xs font-medium text-primary hover:underline">
                            + 添加提醒
                        </Link>
                    </div>
                    {sortedReminders.length === 0 ? (
                        <div className="rounded-2xl bg-black/[0.03] dark:bg-white/[0.05] px-3.5 py-3 text-xs text-gray-500 dark:text-gray-400 flex items-center justify-between">
                            <span>今天暂无待办提醒，写一条备忘录试试吧</span>
                            <span className="material-symbols-outlined text-[16px] text-primary/70">event_available</span>
                        </div>
                    ) : (
                        <div className="flex flex-col gap-2">
                            {sortedReminders.map((r) => {
                                const timeInfo = formatReminderTime(r.remindAt);
                                return (
                                    <div
                                        key={r.noteId}
                                        className="tactile-card flex items-center justify-between gap-2.5 rounded-2xl px-3.5 py-2.5"
                                    >
                                        <button
                                            type="button"
                                            onClick={() => void handleCompleteReminder(r.noteId)}
                                            aria-label="完成提醒"
                                            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-primary/50 text-transparent hover:border-primary hover:bg-primary/10 hover:text-primary transition-colors cursor-pointer"
                                        >
                                            <span className="material-symbols-outlined text-[14px]">check</span>
                                        </button>
                                        <Link
                                            to={`/notes/${r.noteId}`}
                                            className="min-w-0 flex-1 text-xs sm:text-sm font-semibold text-gray-900 dark:text-white truncate hover:text-primary"
                                        >
                                            {r.title}
                                        </Link>
                                        <span
                                            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-mono font-medium ${
                                                timeInfo.overdue
                                                    ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                                                    : timeInfo.isToday
                                                      ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                                                      : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                                            }`}
                                        >
                                            {timeInfo.label}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </section>

                {/* 5. Pinned & Recent Spotlight (Max 4, full library lives in Folders) */}
                <section className="flex flex-col gap-3 liquid-spring-in" style={{ animationDelay: '170ms' }}>
                    <div className="flex items-center justify-between px-1">
                        <div className="flex items-center gap-1.5">
                            <span className="material-symbols-outlined text-primary text-[19px]">push_pin</span>
                            <h3 className="text-sm sm:text-base font-bold text-gray-900 dark:text-white">置顶与最近</h3>
                        </div>
                        <Link
                            to="/folders"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                        >
                            <span>去文件夹看全部</span>
                            <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
                        </Link>
                    </div>
                    {spotlightNotes.length === 0 ? (
                        <div className="liquid-glass-panel rounded-3xl p-6 text-center">
                            <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mb-3">{t('dashboard.emptyBody')}</p>
                            <Link
                                to="/create"
                                className="tactile-btn-primary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-white"
                            >
                                <span className="material-symbols-outlined text-[16px]">add</span>
                                <span>{t('dashboard.createNote')}</span>
                            </Link>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {spotlightNotes.map((note) => (
                                <NoteCard
                                    key={note.id}
                                    id={note.id}
                                    title={note.title}
                                    content={note.content || ''}
                                    date={relativeTime(note.updated_at)}
                                    tag={note.tags?.[0]?.name || ''}
                                    tagColor={(note.tags?.[0]?.color as 'green' | 'purple' | 'blue' | 'gray' | 'yellow') || 'gray'}
                                    isPinned={note.is_pinned}
                                    onUpdate={loadData}
                                />
                            ))}
                        </div>
                    )}
                </section>
            </div>
        </div>
    );
};

export default Dashboard;
