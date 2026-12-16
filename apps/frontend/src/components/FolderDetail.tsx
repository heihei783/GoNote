import { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { folderService } from '../services/folderService';
import { noteService } from '../services/noteService';
import type { Folder, Note } from '../types';
import NoteCard from './NoteCard';
import { useToast } from '../hooks/useToast';
import { useI18n } from '../i18n/I18nContext';

const FolderDetail = () => {
    const { id } = useParams<{ id: string }>();
    const { t, noteCount, relativeTime, errorText } = useI18n();
    const { showSuccess, showError } = useToast();
    const [folder, setFolder] = useState<Folder | null>(null);
    const [notes, setNotes] = useState<Note[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isEditing, setIsEditing] = useState(false);
    const [editName, setEditName] = useState('');
    const [editDescription, setEditDescription] = useState('');

    const loadData = useCallback(async () => {
        if (!id) return;
        try {
            const [folderData, notesData] = await Promise.all([
                folderService.getById(id),
                noteService.getAll({ folder_id: id, page_size: 50 })
            ]);
            setFolder(folderData);
            setNotes(notesData.notes || []);
            setEditName(folderData.name);
            setEditDescription(folderData.description || '');
        } catch (error) {
            console.error('Failed to load folder:', error);
            showError(errorText(error) || t('folders.notFound'));
        } finally {
            setIsLoading(false);
        }
    }, [id, showError, t, errorText]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const handleSave = async () => {
        if (!id || !editName.trim()) {
            showError(t('folders.nameRequired'));
            return;
        }
        try {
            const updated = await folderService.update(id, {
                name: editName.trim(),
                description: editDescription || undefined,
            });
            setFolder(updated);
            setIsEditing(false);
            showSuccess(t('folders.updated'));
        } catch (error) {
            showError(errorText(error) || t('folders.failedUpdate'));
        }
    };

    if (isLoading) {
        return (
            <div className="flex-1 flex items-center justify-center">
                <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary"></div>
            </div>
        );
    }

    if (!folder) {
        return (
            <div className="flex-1 flex flex-col items-center justify-center">
                <span className="material-symbols-outlined text-[64px] text-gray-300 dark:text-gray-600 mb-4">folder_off</span>
                <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">{t('folders.notFound')}</h3>
                <Link to="/folders" className="text-primary hover:text-primary/80">{t('folders.backToList')}</Link>
            </div>
        );
    }

    return (
        <div className="flex-1 overflow-y-auto p-4 md:p-8">
            <div className="mx-auto flex max-w-6xl flex-col gap-6 md:gap-8">
                {/* Header */}
                <div className="flex items-center justify-between gap-3">
                    <Link className="flex items-center gap-2 text-sm font-medium text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white transition-colors" to="/folders">
                        <span className="material-symbols-outlined text-[20px]">arrow_back</span>
                        {t('folders.backToFolders')}
                    </Link>
                    {!isEditing && (
                        <button
                            onClick={() => setIsEditing(true)}
                            className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-gray-600 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 dark:bg-card-dark dark:border-border-dark dark:text-gray-300 dark:hover:bg-white/5 transition-all cursor-pointer"
                        >
                            <span className="material-symbols-outlined text-[18px]">edit</span>
                            {t('common.edit')}
                        </button>
                    )}
                </div>

                {/* Folder Info */}
                <div className="rounded-xl border border-border-light bg-card-light p-4 md:p-6 dark:border-border-dark dark:bg-card-dark">
                    {isEditing ? (
                        <div className="flex flex-col gap-4">
                            <input
                                className="w-full bg-transparent p-0 text-2xl font-bold text-gray-900 placeholder-gray-400 focus:ring-0 dark:text-white dark:placeholder-gray-500 border-none outline-none"
                                value={editName}
                                onChange={(e) => setEditName(e.target.value)}
                                placeholder={t('folders.name')}
                            />
                            <textarea
                                className="w-full bg-gray-50 dark:bg-[#282839] rounded-lg p-3 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-border-dark resize-none"
                                value={editDescription}
                                onChange={(e) => setEditDescription(e.target.value)}
                                placeholder={t('folders.descriptionEditPlaceholder')}
                                rows={2}
                            />
                            <div className="flex gap-2">
                                <button
                                    onClick={() => {
                                        setIsEditing(false);
                                        setEditName(folder.name);
                                        setEditDescription(folder.description || '');
                                    }}
                                    className="px-4 py-2 text-sm font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/5 rounded-lg cursor-pointer"
                                >
                                    {t('common.cancel')}
                                </button>
                                <button
                                    onClick={handleSave}
                                    className="px-4 py-2 text-sm font-semibold text-white bg-primary rounded-lg hover:bg-primary/90 cursor-pointer"
                                >
                                    {t('common.save')}
                                </button>
                            </div>
                        </div>
                    ) : (
                        <div className="flex items-start gap-4">
                            <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary`}>
                                <span className="material-symbols-outlined text-[28px]">{folder.icon || 'folder'}</span>
                            </div>
                            <div className="flex-1">
                                <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{folder.name}</h1>
                                <p className="text-gray-500 dark:text-gray-400 mt-1">{folder.description || t('common.noDescription')}</p>
                                <p className="text-sm text-gray-400 dark:text-gray-500 mt-2">{noteCount(notes.length)}</p>
                            </div>
                        </div>
                    )}
                </div>

                {/* Notes in Folder */}
                <div className="flex flex-col gap-4">
                    <div className="flex items-center justify-between gap-3">
                        <h2 className="text-lg font-semibold text-gray-900 dark:text-white">{t('folders.notesInFolder')}</h2>
                        <Link to={`/create?folderId=${encodeURIComponent(folder.id)}`} className="tactile-btn-primary flex items-center gap-2 rounded-2xl px-4 py-2 text-sm font-semibold text-white">
                            <span className="material-symbols-outlined text-[18px]">add</span>
                            {t('folders.addNote')}
                        </Link>
                    </div>

                    {notes.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-12 text-center rounded-xl border border-dashed border-gray-300 dark:border-border-dark">
                            <span className="material-symbols-outlined text-[48px] text-gray-300 dark:text-gray-600 mb-3">note_add</span>
                            <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-1">{t('folders.emptyNotesTitle')}</h3>
                            <p className="text-sm text-gray-500 dark:text-gray-400">{t('folders.emptyNotesBody')}</p>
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
                                    isPinned={note.is_pinned}
                                    onUpdate={loadData}
                                />
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default FolderDetail;
