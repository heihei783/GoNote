import React from 'react';
import { Link } from 'react-router-dom';
import { noteService } from '../services/noteService';
import { htmlToPreview } from '../lib/preview';
import { useToast } from '../hooks/useToast';
import { useI18n } from '../i18n/I18nContext';
import { useConfirmModal } from './ConfirmModal';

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
            showSuccess(t('note.deleted'));
            onUpdate?.();
        } catch (error) {
            showError(errorText(error) || t('note.failedDelete'));
        }
    };

    const cardContent = (
        <>
            <ConfirmModal />
            <div className="group relative flex flex-col justify-between overflow-hidden rounded-xl border border-border-light bg-card-light p-5 shadow-sm transition-all hover:shadow-md hover:-translate-y-0.5 dark:border-border-dark dark:bg-card-dark cursor-pointer">
                {/* Action buttons - always visible on touch devices, hover-revealed on desktop */}
                <div className={`absolute right-3 top-3 opacity-100 md:opacity-0 transition-opacity md:group-hover:opacity-100 flex gap-1`}>
                    <button
                        onClick={handleTogglePin}
                        className={`rounded-full p-1 transition-colors cursor-pointer ${isPinned ? 'text-primary bg-primary/10 hover:bg-primary/20' : 'text-gray-400 hover:bg-gray-100 hover:text-primary dark:hover:bg-white/10'}`}
                        title={isPinned ? t('note.unpin') : t('note.pin')}
                    >
                        <span className={`material-symbols-outlined text-[18px] ${isPinned ? 'fill-1' : ''}`}>push_pin</span>
                    </button>
                    <button
                        onClick={handleDelete}
                        className="rounded-full p-1 text-gray-400 hover:bg-red-100 hover:text-red-600 dark:hover:bg-red-900/20 dark:hover:text-red-400 cursor-pointer"
                        title={t('common.delete')}
                    >
                        <span className="material-symbols-outlined text-[18px]">delete</span>
                    </button>
                </div>

                {/* Pinned indicator */}
                {isPinned && (
                    <div className="absolute left-0 top-0 w-1 h-full bg-primary rounded-l-xl"></div>
                )}

                <div className="mb-4">
                    <h3 className={`mb-2 text-lg font-semibold text-gray-900 dark:text-white ${isPinned ? 'pr-16' : 'pr-8'}`}>{title}</h3>
                    {children ? (
                        children
                    ) : (
                        <p className="line-clamp-3 text-sm leading-relaxed text-gray-600 dark:text-gray-400">
                            {content.startsWith('<') ? htmlToPreview(content, 180) : content}
                        </p>
                    )}
                </div>
                <div className="flex items-center justify-between border-t border-border-light pt-4 dark:border-border-dark">
                    {tag ? (
                        <span className={`inline-flex items-center rounded-md px-2 py-1 text-xs font-medium ring-1 ring-inset ${getTagStyles(tagColor)}`}>{tag}</span>
                    ) : (
                        <span></span>
                    )}
                    <span className="text-xs text-gray-400">{date}</span>
                </div>
            </div>
        </>
    );

    if (id) {
        return <Link to={`/notes/${id}`}>{cardContent}</Link>;
    }

    return cardContent;
};

export default NoteCard;
