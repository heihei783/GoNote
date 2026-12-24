import { useEffect, useState, useCallback, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { noteService } from '../services/noteService';
import { localLedgerService } from '../services/local/ledgerService';
import type { MonthlySummary, Note } from '../types';
import NoteCard from './NoteCard';
import { useI18n } from '../i18n/I18nContext';
import { useToast } from '../hooks/useToast';
import { formatCents } from '../lib/export';
import { computeBudgetProgress, getBudgetConfig } from '../lib/budget';
import { hapticLight, hapticSuccess } from '../lib/haptics';
import { cancelNoteReminder, listReminders, type NoteReminder } from '../lib/reminders';
import { fetchCurrentWeather, readCachedWeather, type WeatherSnapshot } from '../lib/weather';
import { WeatherIcon } from './ui/WeatherIcon';
import { CalendarJournalModal } from './ui/CalendarJournalModal';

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
    const [quickText, setQuickText] = useState('');
    const [savingQuick, setSavingQuick] = useState(false);
    const [showCalendar, setShowCalendar] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const budgetConfig = useMemo(() => getBudgetConfig(), []);

    const loadData = useCallback(async () => {
        try {
            const [notesRes, ledgerSummary] = await Promise.all([
                noteService.getAll({ page_size: 16 }),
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
        hapticSuccess();
        await cancelNoteReminder(noteId);
        setReminders(listReminders());
        showSuccess('已完成该备忘提醒');
    };

    const handleQuickNote = async () => {
        const text = quickText.trim();
        if (!text || savingQuick) return;
        setSavingQuick(true);
        try {
            const firstLine = text.split(/\r?\n/)[0] || text;
            const title = firstLine.length > 26 ? `${firstLine.slice(0, 26)}...` : firstLine;
            await noteService.create({ title, content: text });
            setQuickText('');
            hapticSuccess();
            showSuccess('闪念笔记已保存');
            await loadData();
        } catch (error) {
            console.error('Quick note failed:', error);
        } finally {
            setSavingQuick(false);
        }
    };

    const handleQuickAI = () => {
        const text = quickText.trim();
        hapticLight();
        navigate(text ? `/ai?prompt=${encodeURIComponent(text)}` : '/ai');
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
                .slice(0, 3),
        [reminders],
    );

    const spotlightNotes = useMemo(() => {
        const pinned = notes.filter((n) => n.is_pinned);
        const recent = notes.filter((n) => !n.is_pinned);
        return [...pinned, ...recent].slice(0, 3);
    }, [notes]);

    if (isLoading) {
        return (
            <div className="flex-1 flex items-center justify-center">
                <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-primary"></div>
            </div>
        );
    }

    return (
        <div className="flex-1 overflow-y-auto p-3 sm:p-5 md:p-6">
            <div className="mx-auto flex max-w-4xl flex-col gap-3.5 pb-6">
                {/* 1. Unified Today Hero: Greeting + Weather + Inline Quick Capture */}
                <section className="liquid-glass-panel rounded-3xl p-4 sm:p-5 space-y-3.5">
                    <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                            <button
                                type="button"
                                onClick={() => {
                                    hapticLight();
                                    setShowCalendar(true);
                                }}
                                className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-mono font-semibold text-primary cursor-pointer hover:bg-primary/15"
                            >
                                <span className="material-symbols-outlined text-[13px]">calendar_month</span>
                                <span>{todayDateLabel}</span>
                            </button>
                            <h2 className="mt-1 text-lg sm:text-2xl font-bold tracking-tight text-gray-900 dark:text-white truncate">
                                {t('dashboard.greetingLine', { greeting: getGreeting(), name: t('dashboard.fallbackName') })}
                            </h2>
                        </div>
                        {weather && (
                            <div className="frosted-squircle-light shrink-0 flex items-center gap-2 rounded-2xl px-3 py-1.5">
                                <WeatherIcon kind={weather.kind} size={24} />
                                <div className="text-right">
                                    <div className="text-sm font-bold text-gray-900 dark:text-white leading-tight">
                                        {weather.temperatureC}°C
                                    </div>
                                    <div className="text-[10px] text-gray-500 dark:text-gray-300 truncate max-w-[68px]">
                                        {weather.conditionText}
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Integrated 1-line Quick Capture */}
                    <div className="flex items-center gap-2 rounded-full bg-black/[0.04] dark:bg-white/[0.08] px-3 py-1.5">
                        <input
                            type="text"
                            value={quickText}
                            onChange={(e) => setQuickText(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') void handleQuickNote();
                            }}
                            placeholder="随手速记灵感，或输入「午饭 28元」交给 AI..."
                            className="flex-1 min-w-0 bg-transparent text-xs sm:text-sm text-gray-900 dark:text-white placeholder-gray-400 outline-none pl-1"
                        />
                        {quickText.trim() ? (
                            <button
                                type="button"
                                onClick={() => void handleQuickNote()}
                                disabled={savingQuick}
                                className="tactile-btn-primary shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold text-white cursor-pointer"
                            >
                                存笔记
                            </button>
                        ) : (
                            <button
                                type="button"
                                onClick={() => {
                                    hapticLight();
                                    navigate('/create');
                                }}
                                title="完整写笔记"
                                className="frosted-squircle-light shrink-0 flex h-7 w-7 items-center justify-center rounded-full text-gray-600 dark:text-gray-200 cursor-pointer"
                            >
                                <span className="material-symbols-outlined text-[16px]">edit</span>
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={handleQuickAI}
                            title="交给 AI 记账或整理"
                            className="frosted-squircle-light shrink-0 flex h-7 w-7 items-center justify-center rounded-full text-primary cursor-pointer"
                        >
                            <span className="material-symbols-outlined text-[16px]">auto_awesome</span>
                        </button>
                    </div>
                </section>

                {/* 2. Monthly Balance & Budget Overview (Tap to open Ledger) */}
                {summary && (
                    <Link
                        to="/ledger"
                        className="nimbus-hero-card relative overflow-hidden rounded-3xl p-4 sm:p-5 text-white transition-transform active:scale-[0.985]"
                    >
                        <div className="relative z-10 flex items-center justify-between gap-2">
                            <div>
                                <span className="text-[11px] font-medium text-white/80">本月结余 ({summary.month})</span>
                                <div className="mt-0.5 text-2xl sm:text-3xl font-bold tracking-tight">
                                    ¥{formatCents(summary.net_cents)}
                                </div>
                            </div>
                            <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-3 py-1 text-xs font-medium backdrop-blur-md">
                                <span>记一笔</span>
                                <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
                            </span>
                        </div>
                        <div className="relative z-10 mt-3 grid grid-cols-2 gap-2.5 border-t border-white/20 pt-2.5 text-xs">
                            <div className="flex items-center justify-between rounded-2xl bg-white/12 px-3 py-1.5">
                                <span className="text-white/80">收入</span>
                                <span className="font-semibold text-cyan-200">+¥{formatCents(summary.total_income_cents)}</span>
                            </div>
                            <div className="flex items-center justify-between rounded-2xl bg-white/12 px-3 py-1.5">
                                <span className="text-white/80">支出</span>
                                <span className="font-semibold text-rose-200">-¥{formatCents(summary.total_expense_cents)}</span>
                            </div>
                        </div>
                        {(() => {
                            const bp = computeBudgetProgress(summary.total_expense_cents, budgetConfig.monthlyLimitCents);
                            if (bp.status === 'unset') return null;
                            const barColor =
                                bp.status === 'exceeded'
                                    ? 'bg-rose-300'
                                    : bp.status === 'warning'
                                      ? 'bg-amber-300'
                                      : 'bg-cyan-300';
                            return (
                                <div className="relative z-10 mt-2.5 space-y-1">
                                    <div className="flex items-center justify-between text-[11px] text-white/90">
                                        <span>月度预算 ({Math.round(bp.ratio * 100)}%)</span>
                                        <span className="font-mono font-semibold">
                                            {bp.remainingCents >= 0
                                                ? `剩余 ¥${formatCents(bp.remainingCents)}`
                                                : `超支 ¥${formatCents(Math.abs(bp.remainingCents))}`}
                                        </span>
                                    </div>
                                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/20">
                                        <div
                                            className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                                            style={{ width: `${bp.percent}%` }}
                                        />
                                    </div>
                                </div>
                            );
                        })()}
                    </Link>
                )}

                {/* 3. Slim Today Reminders (Collapses to 1 compact bar when empty) */}
                {sortedReminders.length === 0 ? (
                    <Link
                        to="/create"
                        className="liquid-glass-panel flex items-center justify-between rounded-2xl px-4 py-2.5 text-xs text-gray-500 dark:text-gray-300 hover:text-primary transition-colors"
                    >
                        <span className="inline-flex items-center gap-2">
                            <span className="material-symbols-outlined text-amber-500 text-[17px]">alarm</span>
                            <span>今日暂无待办提醒</span>
                        </span>
                        <span className="font-semibold text-primary">+ 设提醒</span>
                    </Link>
                ) : (
                    <section className="liquid-glass-panel rounded-3xl p-3.5 space-y-2">
                        <div className="flex items-center justify-between px-1">
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-800 dark:text-white">
                                <span className="material-symbols-outlined text-amber-500 text-[17px]">alarm</span>
                                <span>待办提醒</span>
                            </span>
                            <Link to="/create" className="text-[11px] font-medium text-primary hover:underline">
                                + 添加
                            </Link>
                        </div>
                        {sortedReminders.map((r) => {
                            const timeInfo = formatReminderTime(r.remindAt);
                            return (
                                <div
                                    key={r.noteId}
                                    className="tactile-card flex items-center justify-between gap-2.5 rounded-2xl px-3 py-2"
                                >
                                    <button
                                        type="button"
                                        onClick={() => void handleCompleteReminder(r.noteId)}
                                        aria-label="完成提醒"
                                        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 border-primary/50 text-transparent hover:border-primary hover:bg-primary/10 hover:text-primary transition-colors cursor-pointer"
                                    >
                                        <span className="material-symbols-outlined text-[13px]">check</span>
                                    </button>
                                    <Link
                                        to={`/notes/${r.noteId}`}
                                        className="min-w-0 flex-1 text-xs font-semibold text-gray-900 dark:text-white truncate hover:text-primary"
                                    >
                                        {r.title}
                                    </Link>
                                    <span
                                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-mono ${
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
                    </section>
                )}

                {/* 4. Compact Spotlight Notes (Max 3) */}
                <section className="space-y-2.5">
                    <div className="flex items-center justify-between px-1">
                        <span className="text-xs font-bold text-gray-700 dark:text-gray-200">置顶与最近</span>
                        <Link
                            to="/folders"
                            className="inline-flex items-center gap-0.5 text-xs font-semibold text-primary hover:underline"
                        >
                            <span>全部文件夹</span>
                            <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
                        </Link>
                    </div>
                    {spotlightNotes.length === 0 ? (
                        <div className="liquid-glass-panel rounded-2xl p-4 text-center text-xs text-gray-400">
                            在上方输入框写下第一条灵感吧
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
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
            <CalendarJournalModal open={showCalendar} onClose={() => setShowCalendar(false)} />
        </div>
    );
};

export default Dashboard;
