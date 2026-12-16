import React from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { noteService } from '../services/noteService';
import { htmlToPreview } from '../lib/preview';
import { useToast } from '../hooks/useToast';
import { useI18n } from '../i18n/I18nContext';
import { useConfirmModal } from './ConfirmModal';
import { cancelNoteReminder, getNoteReminder } from '../lib/reminders';
import { getNoteWeather, removeNoteWeather } from '../lib/weather';
import { WeatherIcon } from './ui/WeatherIcon';

interface NoteCardProps {
    id?: string;
    title: string;
    content: string;
    date: string;
    tag: string;
    tagColor: 'green' | 'purple' | 'blue' | 'gray' | 'yellow';
    isPinned?: boolean;
    children?: React.ReactNode;
    onUpdate?: () => void;
}

const NoteCard = ({ id, title, content, date, tag, tagColor, isPinned, children, onUpdate }: NoteCardProps) => {
    const { t, errorText } = useI18n();
    const { showSuccess, showError } = useToast();
    const { confirm, ConfirmModal } = useConfirmModal();

    const getTagStyles = (color: string) => {
        switch (color) {
            case 'purple':
                return 'bg-purple-50 text-purple-700 ring-purple-700/10 dark:bg-primary/10 dark:text-primary dark:ring-primary/20';
            case 'green':
                return 'bg-green-50 text-green-700 ring-green-600/20 dark:bg-green-900/20 dark:text-green-400 dark:ring-green-900/40';
            case 'blue':
                return 'bg-blue-50 text-blue-700 ring-blue-700/10 dark:bg-blue-900/20 dark:text-blue-400 dark:ring-blue-900/40';
            case 'yellow':
                return 'bg-yellow-50 text-yellow-700 ring-yellow-600/20 dark:bg-yellow-900/20 dark:text-yellow-400 dark:ring-yellow-900/40';
            default:
                return 'bg-gray-50 text-gray-600 ring-gray-600/20 dark:bg-gray-800 dark:text-gray-300 dark:ring-gray-700';
        }
    };

    const handleTogglePin = async (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (!id) return;
        try {
            await noteService.update(id, { is_pinned: !isPinned });
            showSuccess(isPinned ? t('note.unpinnedToast') : t('note.pinnedToast'));
            onUpdate?.();
        } catch (error) {
            showError(errorText(error) || t('note.failedPin'));
        }
    };

    const handleDelete = async (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (!id) return;

        const confirmed = await confirm({
            title: t('note.deleteTitle'),
            message: t('note.deleteMessage', { title }),
            confirmText: t('common.delete'),
            cancelText: t('common.cancel'),
            type: 'danger',
        });

        if (!confirmed) return;

        try {
            await noteService.delete(id);
            await cancelNoteReminder(id);
            removeNoteWeather(id);
            toast.success(t('note.deleted'));
            onUpdate?.();
        } catch (error) {
            showError(errorText(error) || t('note.failedDelete'));
        }
    };

    const weather = id ? getNoteWeather(id) : undefined;
    const reminder = id ? getNoteReminder(id) : undefined;
    const reminderLabel = reminder
        ? (() => {
              const d = new Date(reminder.remindAt);
              const pad = (n: number) => String(n).padStart(2, '0');
              return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
          })()
        : '';

    const cardContent = (
        <div className="frosted-folder group relative pt-1.5 cursor-pointer h-full flex flex-col">
            {/* Subtle peeking back sheet behind the note */}
            <div className="pointer-events-none mx-2.5 h-3 rounded-t-xl bg-gradient-to-r from-indigo-200/75 via-purple-100/80 to-sky-200/75 dark:from-indigo-500/30 dark:via-purple-500/25 dark:to-sky-500/30 border border-white/70 dark:border-white/15 shadow-xs transition-transform duration-300 group-hover:-translate-y-0.5" />

            {/* Front Frosted-Glass Note Card */}
            <div className="frosted-folder-pocket relative -mt-1.5 flex h-full flex-1 flex-col justify-between overflow-hidden rounded-2xl p-3.5">
                {/* Action buttons - always visible on touch devices, hover-revealed on desktop */}
                <div className="absolute right-2.5 top-2.5 z-10 opacity-100 md:opacity-0 transition-opacity md:group-hover:opacity-100 flex gap-1">
                    <button
                        onClick={handleTogglePin}
                        className={`frosted-squircle-light flex h-6 w-6 items-center justify-center rounded-lg cursor-pointer ${isPinned ? 'text-primary' : 'text-gray-400 hover:text-primary'}`}
                        title={isPinned ? t('note.unpin') : t('note.pin')}
                    >
                        <span className={`material-symbols-outlined text-[13px] ${isPinned ? 'fill-1' : ''}`}>push_pin</span>
                    </button>
                    <button
                        onClick={handleDelete}
                        className="frosted-squircle-light flex h-6 w-6 items-center justify-center rounded-lg text-gray-400 hover:text-red-500 cursor-pointer"
                        title={t('common.delete')}
                    >
                        <span className="material-symbols-outlined text-[13px]">delete</span>
                    </button>
                </div>

                {/* Pinned indicator */}
                {isPinned && (
                    <div className="absolute left-0 top-0 w-1 h-full bg-gradient-to-b from-primary via-purple-400 to-sky-400 rounded-l-2xl"></div>
                )}

                <div className="min-w-0">
                    <div className="mb-1 flex items-center gap-1.5 pr-14">
                        <span className="font-mono text-[9px] tracking-wider uppercase text-gray-400 dark:text-gray-400 shrink-0">
                            NOTE
                        </span>
                        <span className="text-gray-300 dark:text-gray-600 text-[10px]">·</span>
                        <span className="font-mono text-[9px] text-gray-400 dark:text-gray-400 truncate">{date}</span>
                    </div>
                    <h3 className="mb-1 text-sm font-bold text-gray-900 dark:text-white truncate pr-12">{title}</h3>
                    {children ? (
                        children
                    ) : (
                        <p className="line-clamp-2 text-xs leading-relaxed text-gray-600 dark:text-gray-300/90">
                            {content.startsWith('<') ? htmlToPreview(content, 120) : content}
                        </p>
                    )}
                    {(reminderLabel || weather) && (
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            {weather && (
                                <span className="inline-flex items-center gap-1 rounded-lg bg-sky-500/12 px-1.5 py-0.5 text-[10px] font-medium text-sky-700 dark:text-sky-300">
                                    <WeatherIcon kind={weather.kind} size={13} />
                                    <span>{weather.conditionText} {weather.temperatureC}°C</span>
                                </span>
                            )}
                            {reminderLabel && (
                                <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-300">
                                    <span className="material-symbols-outlined text-[12px]">alarm</span>
                                    <span>{reminderLabel}</span>
                                </span>
                            )}
                        </div>
                    )}
                </div>
                <div className="mt-2.5 flex items-center justify-between gap-1.5 border-t border-black/5 dark:border-white/10 pt-2">
                    {tag ? (
                        <span className={`inline-flex items-center rounded-lg px-2 py-0.5 text-[10px] font-medium ring-1 ring-inset truncate max-w-[65%] ${getTagStyles(tagColor)}`}>{tag}</span>
                    ) : (
                        <span></span>
                    )}
                    <span className="material-symbols-outlined text-[15px] text-gray-400/80 group-hover:text-primary transition-colors">arrow_forward</span>
                </div>
            </div>
        </div>
    );

    return (
        <>
            <ConfirmModal />
            {id ? <Link to={`/notes/${id}`}>{cardContent}</Link> : cardContent}
        </>
    );
};

export default NoteCard;
