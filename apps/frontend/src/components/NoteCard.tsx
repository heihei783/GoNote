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
        <div className="group relative flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-pink-200/60 bg-white/85 p-3.5 shadow-sm transition-all hover:border-primary/40 hover:shadow-md hover:shadow-purple-500/10 hover:-translate-y-0.5 dark:border-border-dark dark:bg-card-dark/90 backdrop-blur-sm cursor-pointer">
            {/* Action buttons - always visible on touch devices, hover-revealed on desktop */}
            <div className="absolute right-2 top-2 opacity-100 md:opacity-0 transition-opacity md:group-hover:opacity-100 flex gap-0.5">
                <button
                    onClick={handleTogglePin}
                    className={`rounded-full p-1 transition-colors cursor-pointer ${isPinned ? 'text-primary bg-primary/10 hover:bg-primary/20' : 'text-gray-400 hover:bg-gray-100 hover:text-primary dark:hover:bg-white/10'}`}
                    title={isPinned ? t('note.unpin') : t('note.pin')}
                >
                    <span className={`material-symbols-outlined text-[15px] ${isPinned ? 'fill-1' : ''}`}>push_pin</span>
                </button>
                <button
                    onClick={handleDelete}
                    className="rounded-full p-1 text-gray-400 hover:bg-red-100 hover:text-red-600 dark:hover:bg-red-900/20 dark:hover:text-red-400 cursor-pointer"
                    title={t('common.delete')}
                >
                    <span className="material-symbols-outlined text-[15px]">delete</span>
                </button>
            </div>

            {/* Pinned indicator */}
            {isPinned && (
                <div className="absolute left-0 top-0 w-1 h-full bg-primary rounded-l-xl"></div>
            )}

            <div className="min-w-0">
                <h3 className="mb-1 text-sm font-semibold text-gray-900 dark:text-white truncate pr-12">{title}</h3>
                {children ? (
                    children
                ) : (
                    <p className="line-clamp-2 text-xs leading-relaxed text-gray-600 dark:text-gray-400">
                        {content.startsWith('<') ? htmlToPreview(content, 120) : content}
                    </p>
                )}
                {(reminderLabel || weather) && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        {weather && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-sky-500/12 px-1.5 py-0.5 text-[10px] font-medium text-sky-700 dark:text-sky-300">
                                <WeatherIcon kind={weather.kind} size={13} />
                                <span>{weather.conditionText} {weather.temperatureC}°C</span>
                            </span>
                        )}
                        {reminderLabel && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-300">
                                <span className="material-symbols-outlined text-[12px]">alarm</span>
                                <span>{reminderLabel}</span>
                            </span>
                        )}
                    </div>
                )}
            </div>
            <div className="mt-2.5 flex items-center justify-between gap-1.5 border-t border-border-light pt-2 dark:border-border-dark">
                {tag ? (
                    <span className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-medium ring-1 ring-inset truncate max-w-[55%] ${getTagStyles(tagColor)}`}>{tag}</span>
                ) : (
                    <span></span>
                )}
                <span className="text-[10px] text-gray-400 shrink-0">{date}</span>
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
