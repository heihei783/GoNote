import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { noteService } from '../services/noteService';
import { tagService } from '../services/tagService';
import type { Note, Tag } from '../types';
import NoteCard from './NoteCard';
import { useI18n } from '../i18n/I18nContext';

const Dashboard = () => {
    const { t, relativeTime } = useI18n();
    const [notes, setNotes] = useState<Note[]>([]);
    const [tags, setTags] = useState<Tag[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [activeFilter, setActiveFilter] = useState<string>('all');
    const [searchQuery, setSearchQuery] = useState('');

    const loadData = useCallback(async () => {
        try {
            const [notesRes, tagsRes] = await Promise.all([
                noteService.getAll({ page_size: 50 }),
                tagService.getAll()
            ]);
            setNotes(notesRes.notes || []);
            setTags(tagsRes || []);
        } catch (error) {
            console.error('Failed to load data:', error);
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const pinnedNotes = notes.filter(note => note.is_pinned);
    const regularNotes = notes.filter(note => !note.is_pinned);

    const filteredNotes = (notesList: Note[]) => {
        const q = searchQuery.trim().toLowerCase();
        return notesList.filter(note => {
            const matchesTag = activeFilter === 'all' || note.tags?.some(tag => tag.id === activeFilter);
            if (!matchesTag) return false;
            if (!q) return true;
            return (
                note.title.toLowerCase().includes(q) ||
                (note.content || '').toLowerCase().includes(q)
            );
        });
    };

    const getGreeting = () => {
        const hour = new Date().getHours();
        if (hour < 12) return t('dashboard.greetingMorning');
        if (hour < 17) return t('dashboard.greetingAfternoon');
        return t('dashboard.greetingEvening');
    };

    const getUserName = () => {
        return t('dashboard.fallbackName');
    };

    const chipClass = (active: boolean) =>
        `whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-medium transition-colors cursor-pointer ${active
            ? 'bg-gray-900 text-white dark:bg-white dark:text-background-dark'
            : 'bg-white text-gray-600 shadow-sm ring-1 ring-inset ring-gray-200 hover:bg-gray-50 dark:bg-card-dark dark:text-gray-300 dark:ring-border-dark dark:hover:bg-white/5'
        }`;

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
                {/* Page Heading & Actions */}
                <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
                    <div>
                        <h2 className="text-2xl md:text-3xl font-bold tracking-tight text-gray-900 dark:text-white">
                            {t('dashboard.greetingLine', { greeting: getGreeting(), name: getUserName() })}
                        </h2>
                        <p className="mt-1 text-gray-500 dark:text-gray-400">{t('dashboard.subtitle')}</p>
                    </div>
                    <Link to="/create" className="flex items-center justify-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 dark:focus:ring-offset-background-dark transition-all cursor-pointer">
                        <span className="material-symbols-outlined text-[20px]">add</span>
                        <span>{t('dashboard.addNote')}</span>
                    </Link>
                </div>
                {/* Upper-middle Search Bar */}
                <div className="relative">
                    <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-4">
                        <span className="material-symbols-outlined text-gray-400 dark:text-gray-500 text-[20px]">search</span>
                    </div>
                    <input
                        type="search"
                        aria-label={t('header.searchPlaceholder')}
                        placeholder={t('header.searchPlaceholder')}
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="block w-full min-h-[46px] rounded-2xl border border-border-light dark:border-border-dark bg-card-light dark:bg-card-dark py-2.5 pl-11 pr-10 text-sm text-gray-900 placeholder-gray-400 shadow-sm focus:outline-none focus:ring-2 focus:ring-primary dark:text-white"
                    />
                    {searchQuery && (
                        <button
                            type="button"
                            aria-label="清空搜索"
                            onClick={() => setSearchQuery('')}
                            className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer"
                        >
                            <span className="material-symbols-outlined text-[18px]">close</span>
                        </button>
                    )}
                </div>

                {/* Filters / Chips */}
                <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-hide">
                    <button onClick={() => setActiveFilter('all')} className={chipClass(activeFilter === 'all')}>
                        {t('dashboard.all')}
                    </button>
                    {tags.map(tag => (
                        <button
                            key={tag.id}
                            onClick={() => setActiveFilter(tag.id)}
                            className={chipClass(activeFilter === tag.id)}
                        >
                            {tag.name}
                        </button>
                    ))}
                    <Link
                        to="/tags"
                        className="whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium border border-dashed border-primary/40 text-primary hover:bg-primary/10 transition-colors shrink-0"
                    >
                        + {t('common.tags')}
                    </Link>
                </div>

                {notes.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-16 text-center">
                        <span className="material-symbols-outlined text-[64px] text-gray-300 dark:text-gray-600 mb-4">note_add</span>
                        <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">{t('dashboard.emptyTitle')}</h3>
                        <p className="text-gray-500 dark:text-gray-400 mb-6">{t('dashboard.emptyBody')}</p>
                        <Link to="/create" className="flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-primary/90">
                            <span className="material-symbols-outlined text-[20px]">add</span>
                            <span>{t('dashboard.createNote')}</span>
                        </Link>
                    </div>
                ) : (
                    <>
                        {/* Pinned Notes Section */}
                        {filteredNotes(pinnedNotes).length > 0 && (
                            <div className="flex flex-col gap-4">
                                <div className="flex items-center gap-2 text-sm font-medium text-gray-500 dark:text-gray-400">
                                    <span className="material-symbols-outlined text-[18px]">push_pin</span>
                                    <span>{t('dashboard.pinnedSection')}</span>
                                </div>
                                <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 md:grid-cols-3 lg:grid-cols-4">
                                    {filteredNotes(pinnedNotes).map(note => (
                                        <NoteCard
                                            key={note.id}
                                            id={note.id}
                                            title={note.title}
                                            content={note.content || ''}
                                            date={relativeTime(note.updated_at)}
                                            tag={note.tags?.[0]?.name || ''}
                                            tagColor={note.tags?.[0]?.color as 'green' | 'purple' | 'blue' | 'gray' | 'yellow' || 'gray'}
                                            isPinned={true}
                                            onUpdate={loadData}
                                        />
                                    ))}
                                </div>
                            </div>
                        )}
                        {/* All Notes Section */}
                        {filteredNotes(regularNotes).length > 0 && (
                            <div className="flex flex-col gap-4">
                                <div className="flex items-center gap-2 text-sm font-medium text-gray-500 dark:text-gray-400">
                                    <span className="material-symbols-outlined text-[18px]">grid_view</span>
                                    <span>{t('dashboard.allNotesSection')}</span>
                                </div>
                                <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 md:grid-cols-3 lg:grid-cols-4">
                                    {filteredNotes(regularNotes).map(note => (
                                        <NoteCard
                                            key={note.id}
                                            id={note.id}
                                            title={note.title}
                                            content={note.content || ''}
                                            date={relativeTime(note.updated_at)}
                                            tag={note.tags?.[0]?.name || ''}
                                            tagColor={note.tags?.[0]?.color as 'green' | 'purple' | 'blue' | 'gray' | 'yellow' || 'gray'}
                                            onUpdate={loadData}
                                        />
                                    ))}
                                </div>
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>
    );
};

export default Dashboard;
