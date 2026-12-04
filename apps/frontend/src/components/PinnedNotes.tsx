import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { noteService } from '../services/noteService';
import type { Note } from '../types';
import NoteCard from './NoteCard';
import { useI18n } from '../i18n/I18nContext';

const PinnedNotes = () => {
    const { t, relativeTime } = useI18n();
    const [notes, setNotes] = useState<Note[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    const loadPinnedNotes = useCallback(async () => {
        try {
            const result = await noteService.getAll({ is_pinned: true, page_size: 50 });
            setNotes(result.notes || []);
        } catch (error) {
            console.error('Failed to load pinned notes:', error);
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        loadPinnedNotes();
    }, [loadPinnedNotes]);

    if (isLoading) {
        return (
            <div className="flex-1 flex items-center justify-center">
                <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary"></div>
            </div>
        );
    }

    return (
        <div className="flex-1 overflow-y-auto p-4 md:p-8">
            <div className="mx-auto flex max-w-6xl flex-col gap-6 md:gap-8">
                <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
                    <div>
                        <h2 className="text-2xl md:text-3xl font-bold tracking-tight text-gray-900 dark:text-white">{t('pinned.title')}</h2>
                        <p className="mt-1 text-gray-500 dark:text-gray-400">{t('pinned.subtitle')}</p>
                    </div>
                    <Link to="/create" className="flex items-center justify-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 dark:focus:ring-offset-background-dark transition-all cursor-pointer">
                        <span className="material-symbols-outlined text-[20px]">add</span>
                        <span>{t('dashboard.addNote')}</span>
                    </Link>
                </div>

                {notes.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-16 text-center">
                        <span className="material-symbols-outlined text-[64px] text-gray-300 dark:text-gray-600 mb-4">push_pin</span>
                        <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">{t('pinned.emptyTitle')}</h3>
                        <p className="text-gray-500 dark:text-gray-400 mb-6">{t('pinned.emptyBody')}</p>
                        <Link to="/dashboard" className="text-primary hover:text-primary/80 font-medium">
                            {t('pinned.goToAll')} →
                        </Link>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {notes.map(note => (
                            <NoteCard
                                key={note.id}
                                id={note.id}
                                title={note.title}
                                content={note.content || ''}
                                date={relativeTime(note.updated_at)}
                                tag={note.tags?.[0]?.name || ''}
                                tagColor={note.tags?.[0]?.color as 'green' | 'purple' | 'blue' | 'gray' | 'yellow' || 'gray'}
                                isPinned={true}
                                onUpdate={loadPinnedNotes}
                            />
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
};

export default PinnedNotes;
