import { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { folderService } from '../services/folderService';
import { noteService } from '../services/noteService';
import type { Folder, CreateFolderRequest, Note } from '../types';
import { useToast } from '../hooks/useToast';
import { useConfirmModal } from './ConfirmModal';
import { useI18n } from '../i18n/I18nContext';
import GlassFolder, { type ArtPreset } from './ui/glass-folder-cards';
import NoteCard from './NoteCard';
import { useBackHandler } from '../lib/backStack';

const FOLDER_COLORS = ['orange', 'pink', 'emerald', 'indigo', 'amber', 'blue', 'purple', 'green'];
const FOLDER_ICONS = ['work', 'face', 'attach_money', 'book', 'restaurant', 'inventory_2', 'school', 'fitness_center'];

const mapColorToArt = (color?: string): ArtPreset => {
    switch (color) {
        case 'orange':
        case 'amber':
            return 'ember';
        case 'pink':
            return 'aurora';
        case 'purple':
        case 'indigo':
            return 'dusk';
        case 'emerald':
        case 'green':
            return 'verdant';
        case 'blue':
        default:
            return 'glacier';
    }
};

const Folders = () => {
    const navigate = useNavigate();
    const { t, noteCount, relativeTime, errorText } = useI18n();
    const { showSuccess, showError } = useToast();
    const { confirm, ConfirmModal } = useConfirmModal();
    const [folders, setFolders] = useState<Folder[]>([]);
    const [notesByFolder, setNotesByFolder] = useState<Record<string, Note[]>>({});
    const [isLoading, setIsLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [editingFolder, setEditingFolder] = useState<Folder | null>(null);
    const nameInputRef = useRef<HTMLInputElement>(null);
    const [isDark, setIsDark] = useState(() => document.documentElement.classList.contains('dark'));
    const [cardWidth, setCardWidth] = useState(() => (typeof window !== 'undefined' && window.innerWidth < 640 ? 162 : 256));
    const [openedFolder, setOpenedFolder] = useState<Folder | null>(null);
    const [overlayClosing, setOverlayClosing] = useState(false);
    const [originOffset, setOriginOffset] = useState<{ dx: number; dy: number }>({ dx: 0, dy: 80 });
    const folderWrapRefs = useRef<Record<string, HTMLDivElement | null>>({});
    const closeTimerRef = useRef<number | null>(null);
    const [folderData, setFolderData] = useState<CreateFolderRequest>({
        name: '',
        description: '',
        icon: 'folder',
        color: 'blue'
    });

    useEffect(() => {
        const updateTheme = () => setIsDark(document.documentElement.classList.contains('dark'));
        const observer = new MutationObserver(updateTheme);
        observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
        const onResize = () => setCardWidth(window.innerWidth < 640 ? 162 : 256);
        window.addEventListener('resize', onResize);
        return () => {
            observer.disconnect();
            window.removeEventListener('resize', onResize);
            if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
        };
    }, []);

    const openFolderOverlay = (folder: Folder) => {
        if (closeTimerRef.current !== null) {
            window.clearTimeout(closeTimerRef.current);
            closeTimerRef.current = null;
        }
        const el = folderWrapRefs.current[folder.id];
        if (el && typeof window !== 'undefined') {
            const rect = el.getBoundingClientRect();
            const dx = rect.left + rect.width / 2 - window.innerWidth / 2;
            const dy = rect.top + rect.height / 2 - window.innerHeight / 2;
            setOriginOffset({ dx, dy });
        } else {
            setOriginOffset({ dx: 0, dy: 80 });
        }
        setOverlayClosing(false);
        setOpenedFolder(folder);
    };

    const closeFolderOverlay = () => {
        if (!openedFolder || overlayClosing) return;
        setOverlayClosing(true);
        closeTimerRef.current = window.setTimeout(() => {
            setOpenedFolder(null);
            setOverlayClosing(false);
            closeTimerRef.current = null;
        }, 300);
    };

    useBackHandler(Boolean(openedFolder) && !overlayClosing, closeFolderOverlay);
    useBackHandler(showModal, () => setShowModal(false));

    const loadFolders = useCallback(async () => {
        try {
            const [data, notesRes] = await Promise.all([
                folderService.getAll(),
                noteService.getAll({ page_size: 100 }),
            ]);
            setFolders(data || []);
            const grouped: Record<string, Note[]> = {};
            for (const note of notesRes.notes || []) {
                if (!note.folder_id) continue;
                if (!grouped[note.folder_id]) grouped[note.folder_id] = [];
                grouped[note.folder_id].push(note);
            }
            setNotesByFolder(grouped);
        } catch (error) {
            console.error('Failed to load folders:', error);
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        loadFolders();
    }, [loadFolders]);

    const openCreateModal = () => {
        setEditingFolder(null);
        setFolderData({ name: '', description: '', icon: 'folder', color: 'blue' });
        setShowModal(true);
    };

    const openEditModal = (folder: Folder, e?: React.MouseEvent) => {
        e?.preventDefault();
        e?.stopPropagation();
        setEditingFolder(folder);
        setFolderData({
            name: folder.name,
            description: folder.description || '',
            icon: folder.icon || 'folder',
            color: folder.color || 'blue'
        });
        setShowModal(true);
    };

    const handleSave = async () => {
        const rawName = (folderData.name || nameInputRef.current?.value || '').trim();
        const descTrimmed = (folderData.description || '').trim();
        const finalName = rawName || (descTrimmed ? descTrimmed.slice(0, 20) : '');
        if (!finalName) {
            showError(t('folders.nameRequired'));
            nameInputRef.current?.focus();
            return;
        }

        const payload: CreateFolderRequest = {
            ...folderData,
            name: finalName,
        };

        try {
            if (editingFolder) {
                const updated = await folderService.update(editingFolder.id, payload);
                setFolders(folders.map(f => f.id === editingFolder.id ? updated : f));
                showSuccess(t('folders.updated'));
            } else {
                const created = await folderService.create(payload);
                setFolders([...folders, created]);
                showSuccess(t('folders.created'));
            }
            setShowModal(false);
        } catch (error) {
            showError(errorText(error) || (editingFolder ? t('folders.failedUpdate') : t('folders.failedCreate')));
        }
    };

    const handleDelete = async (folder: Folder, e?: React.MouseEvent) => {
        e?.preventDefault();
        e?.stopPropagation();

        const confirmed = await confirm({
            title: t('folders.deleteTitle'),
            message: t('folders.deleteMessage', { name: folder.name }),
            confirmText: t('common.delete'),
            cancelText: t('common.cancel'),
            type: 'danger',
        });

        if (!confirmed) return;

        try {
            await folderService.delete(folder.id);
            setFolders(folders.filter(f => f.id !== folder.id));
            showSuccess(t('folders.deleted'));
        } catch (error) {
            showError(errorText(error) || t('folders.failedDelete'));
        }
    };

    const getColorClasses = (color: string | undefined) => {
        const colors: Record<string, { bg: string; text: string; accent: string; backGradient: string; tint: string }> = {
            orange: {
                bg: 'bg-orange-100 dark:bg-orange-900/30',
                text: 'text-orange-600 dark:text-orange-400',
                accent: 'bg-orange-500',
                backGradient: 'from-orange-400/85 via-amber-500/75 to-rose-400/80',
                tint: 'from-orange-200/30 via-transparent to-transparent dark:from-orange-500/20',
            },
            pink: {
                bg: 'bg-pink-100 dark:bg-pink-900/30',
                text: 'text-pink-600 dark:text-pink-400',
                accent: 'bg-pink-500',
                backGradient: 'from-pink-400/85 via-rose-400/75 to-fuchsia-400/80',
                tint: 'from-pink-200/30 via-transparent to-transparent dark:from-pink-500/20',
            },
            emerald: {
                bg: 'bg-emerald-100 dark:bg-emerald-900/30',
                text: 'text-emerald-600 dark:text-emerald-400',
                accent: 'bg-emerald-500',
                backGradient: 'from-emerald-400/85 via-teal-400/75 to-cyan-400/80',
                tint: 'from-emerald-200/30 via-transparent to-transparent dark:from-emerald-500/20',
            },
            indigo: {
                bg: 'bg-indigo-100 dark:bg-indigo-900/30',
                text: 'text-indigo-600 dark:text-indigo-400',
                accent: 'bg-indigo-500',
                backGradient: 'from-indigo-400/85 via-violet-500/75 to-blue-400/80',
                tint: 'from-indigo-200/30 via-transparent to-transparent dark:from-indigo-500/20',
            },
            amber: {
                bg: 'bg-amber-100 dark:bg-amber-900/30',
                text: 'text-amber-600 dark:text-amber-400',
                accent: 'bg-amber-500',
                backGradient: 'from-amber-400/85 via-orange-400/75 to-yellow-400/80',
                tint: 'from-amber-200/30 via-transparent to-transparent dark:from-amber-500/20',
            },
            blue: {
                bg: 'bg-blue-100 dark:bg-blue-900/30',
                text: 'text-blue-600 dark:text-blue-400',
                accent: 'bg-blue-500',
                backGradient: 'from-sky-400/85 via-blue-500/75 to-indigo-400/80',
                tint: 'from-sky-200/30 via-transparent to-transparent dark:from-sky-500/20',
            },
            purple: {
                bg: 'bg-purple-100 dark:bg-purple-900/30',
                text: 'text-purple-600 dark:text-purple-400',
                accent: 'bg-purple-500',
                backGradient: 'from-purple-400/85 via-fuchsia-400/75 to-indigo-400/80',
                tint: 'from-purple-200/30 via-transparent to-transparent dark:from-purple-500/20',
            },
            green: {
                bg: 'bg-green-100 dark:bg-green-900/30',
                text: 'text-green-600 dark:text-green-400',
                accent: 'bg-green-500',
                backGradient: 'from-green-400/85 via-emerald-400/75 to-teal-400/80',
                tint: 'from-green-200/30 via-transparent to-transparent dark:from-green-500/20',
            },
        };
        return colors[color || 'blue'] || colors.blue;
    };

    if (isLoading) {
        return (
            <div className="flex-1 flex items-center justify-center">
                <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary"></div>
            </div>
        );
    }

    return (
        <div className="flex-1 overflow-y-auto p-3 sm:p-5 md:p-6">
            <ConfirmModal />
            <div className="mx-auto flex max-w-6xl flex-col gap-3.5 sm:gap-5">
                {/* Compact Header */}
                <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                        <h2 className="text-lg sm:text-2xl font-bold tracking-tight text-gray-900 dark:text-white truncate">{t('folders.title')}</h2>
                        <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{t('folders.subtitle')}</p>
                    </div>
                    <button
                        onClick={openCreateModal}
                        className="tactile-btn-primary flex items-center justify-center gap-1.5 rounded-2xl px-3.5 py-2 text-xs sm:text-sm font-semibold text-white cursor-pointer shrink-0"
                    >
                        <span className="material-symbols-outlined text-[18px]">create_new_folder</span>
                        <span>{t('folders.new')}</span>
                    </button>
                </div>

                {folders.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-12 text-center">
                        <span className="material-symbols-outlined text-[52px] text-gray-300 dark:text-gray-600 mb-3">folder_off</span>
                        <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-1">{t('folders.emptyTitle')}</h3>
                        <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mb-5">{t('folders.emptyBody')}</p>
                        <button
                            onClick={openCreateModal}
                            className="flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-sm hover:bg-primary/90"
                        >
                            <span className="material-symbols-outlined text-[18px]">create_new_folder</span>
                            <span>{t('folders.createFirst')}</span>
                        </button>
                    </div>
                ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 justify-items-center gap-x-4 gap-y-8 sm:gap-x-8 sm:gap-y-10 pt-2 pb-6">
                        {folders.map((folder, index) => {
                            return (
                                <div
                                    key={folder.id}
                                    ref={(el) => {
                                        folderWrapRefs.current[folder.id] = el;
                                    }}
                                    className="flex justify-center"
                                >
                                    <GlassFolder
                                        label={folder.name}
                                        meta={noteCount(folder.note_count)}
                                        tone={isDark ? 'dark' : 'light'}
                                        art={mapColorToArt(folder.color)}
                                        seed={index + 1}
                                        width={cardWidth}
                                        appearDelay={Math.min(index * 90, 360)}
                                        files={[]}
                                        open={openedFolder?.id === folder.id && !overlayClosing}
                                        action="more"
                                        onFolderClick={() => openFolderOverlay(folder)}
                                        menu={[
                                            {
                                                label: t('dashboard.addNote'),
                                                onSelect: () => navigate(`/create?folderId=${encodeURIComponent(folder.id)}`),
                                            },
                                            {
                                                label: t('common.edit'),
                                                onSelect: () => openEditModal(folder),
                                            },
                                            {
                                                label: t('common.delete'),
                                                danger: true,
                                                onSelect: () => void handleDelete(folder),
                                            },
                                        ]}
                                    />
                                </div>
                            );
                        })}
                    </div>
                )}

                {/* Fullscreen Fly-Out Opened Folder Overlay (Portaled above BottomNav) */}
                {openedFolder && createPortal(
                    <div
                        className={`fixed inset-0 z-[9990] flex flex-col bg-black/35 backdrop-blur-xl ${
                            overlayClosing ? 'folder-overlay-backdrop-out' : 'folder-overlay-backdrop-in'
                        }`}
                        onClick={closeFolderOverlay}
                    >
                        <div
                            className={`flex-1 flex flex-col overflow-hidden bg-background-light/90 dark:bg-[#131029]/92 backdrop-blur-2xl ${
                                overlayClosing ? 'folder-shell-close' : 'folder-shell-open'
                            }`}
                            style={{
                                '--origin-dx': `${originOffset.dx.toFixed(1)}px`,
                                '--origin-dy': `${originOffset.dy.toFixed(1)}px`,
                            } as React.CSSProperties}
                            onClick={(e) => e.stopPropagation()}
                        >
                            {/* Liquid Glass Top Bar */}
                            <div className="liquid-glass-panel mx-3 mt-[calc(env(safe-area-inset-top)+12px)] sm:mx-6 sm:mt-5 rounded-full px-4 py-2.5 flex items-center justify-between gap-3 shrink-0">
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${getColorClasses(openedFolder.color).bg} ${getColorClasses(openedFolder.color).text}`}>
                                        <span className="material-symbols-outlined text-[20px]">{openedFolder.icon || 'folder'}</span>
                                    </div>
                                    <div className="min-w-0">
                                        <h3 className="text-base sm:text-lg font-bold text-gray-900 dark:text-white truncate">{openedFolder.name}</h3>
                                        <p className="text-[11px] font-mono text-gray-500 dark:text-gray-300 truncate">
                                            {noteCount((notesByFolder[openedFolder.id] || []).length)}
                                        </p>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={closeFolderOverlay}
                                    aria-label={t('common.cancel')}
                                    className="frosted-squircle-light flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-gray-600 dark:text-gray-200 cursor-pointer"
                                >
                                    <span className="material-symbols-outlined text-[20px]">close</span>
                                </button>
                            </div>

                            {/* Flying Note Cards Grid */}
                            <div className="flex-1 overflow-y-auto p-3.5 sm:p-6 pb-[calc(env(safe-area-inset-bottom)+84px)]">
                                {(notesByFolder[openedFolder.id] || []).length === 0 ? (
                                    <div className="h-full flex flex-col items-center justify-center text-center py-12 liquid-spring-in">
                                        <span className="material-symbols-outlined text-[56px] text-gray-300 dark:text-gray-600 mb-3">note_add</span>
                                        <h4 className="text-lg font-semibold text-gray-900 dark:text-white mb-1">{t('folders.emptyNotesTitle')}</h4>
                                        <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mb-5">{t('folders.emptyNotesBody')}</p>
                                        <button
                                            type="button"
                                            onClick={() => navigate(`/create?folderId=${encodeURIComponent(openedFolder.id)}`)}
                                            className="tactile-btn-primary flex items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
                                        >
                                            <span className="material-symbols-outlined text-[18px]">add</span>
                                            <span>{t('folders.addNote')}</span>
                                        </button>
                                    </div>
                                ) : (
                                    <div className="mx-auto max-w-6xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4 pb-8">
                                        {(notesByFolder[openedFolder.id] || []).map((note, idx) => {
                                            const colOffset = (idx % 3 - 1) * -46;
                                            const rowOffset = 140 + Math.floor(idx / 3) * 40;
                                            const rot = (idx % 2 === 0 ? -1 : 1) * (4 + (idx % 3) * 2);
                                            const delayMs = overlayClosing
                                                ? Math.max(0, ((notesByFolder[openedFolder.id] || []).length - 1 - idx) * 22)
                                                : Math.min(idx * 48, 280);
                                            return (
                                                <div
                                                    key={note.id}
                                                    className={overlayClosing ? 'folder-card-fly-back' : 'folder-card-fly-out'}
                                                    style={{
                                                        '--fly-dx': `${originOffset.dx * 0.45 + colOffset}px`,
                                                        '--fly-dy': `${Math.max(90, originOffset.dy * 0.45 + rowOffset)}px`,
                                                        '--fly-rot': `${rot}deg`,
                                                        '--fly-delay': `${delayMs}ms`,
                                                    } as React.CSSProperties}
                                                >
                                                    <NoteCard
                                                        id={note.id}
                                                        title={note.title}
                                                        content={note.content || ''}
                                                        date={relativeTime(note.updated_at)}
                                                        tag={note.tags?.[0]?.name || ''}
                                                        tagColor={(note.tags?.[0]?.color as 'green' | 'purple' | 'blue' | 'gray' | 'yellow') || 'gray'}
                                                        isPinned={note.is_pinned}
                                                        onUpdate={loadFolders}
                                                    />
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>

                            {/* Thumb-friendly Bottom-Right Floating Add Note Button */}
                            {(notesByFolder[openedFolder.id] || []).length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => navigate(`/create?folderId=${encodeURIComponent(openedFolder.id)}`)}
                                    className="tactile-btn-primary fixed right-5 bottom-[calc(env(safe-area-inset-bottom)+28px)] z-30 flex items-center gap-1.5 rounded-full px-4 py-3 text-sm font-semibold text-white shadow-xl cursor-pointer"
                                >
                                    <span className="material-symbols-outlined text-[20px]">add</span>
                                    <span>{t('folders.addNote')}</span>
                                </button>
                            )}
                        </div>
                    </div>,
                    document.body,
                )}

                {/* Create/Edit Modal (Liquid Glass Spring) */}
                {showModal && (
                    <div className="fixed inset-0 bg-black/45 backdrop-blur-md flex items-center justify-center z-50 p-4">
                        <div className="liquid-glass-panel liquid-spring-in rounded-3xl p-5 sm:p-6 w-full max-w-md max-h-[85vh] overflow-y-auto">
                            <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-4">
                                {editingFolder ? t('folders.modalEdit') : t('folders.modalCreate')}
                            </h3>
                            <div className="flex flex-col gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">{t('folders.name')}</label>
                                    <input
                                        ref={nameInputRef}
                                        autoFocus
                                        type="text"
                                        value={folderData.name}
                                        onChange={(e) => setFolderData({ ...folderData, name: e.target.value })}
                                        className="tactile-input w-full rounded-2xl px-3.5 py-2.5 text-sm text-gray-900 dark:text-white"
                                        placeholder={t('folders.namePlaceholder')}
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">{t('folders.description')}</label>
                                    <textarea
                                        value={folderData.description || ''}
                                        onChange={(e) => setFolderData({ ...folderData, description: e.target.value })}
                                        className="tactile-input w-full rounded-2xl px-3.5 py-2.5 text-sm text-gray-900 dark:text-white"
                                        placeholder={t('folders.descriptionPlaceholder')}
                                        rows={2}
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">{t('folders.color')}</label>
                                    <div className="flex gap-2 flex-wrap">
                                        {FOLDER_COLORS.map(color => (
                                            <button
                                                type="button"
                                                key={color}
                                                onClick={() => setFolderData({ ...folderData, color })}
                                                aria-label={color}
                                                className={`w-8 h-8 rounded-full ${getColorClasses(color).accent} ${folderData.color === color ? 'ring-2 ring-offset-2 ring-primary' : ''} cursor-pointer`}
                                            />
                                        ))}
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">{t('folders.icon')}</label>
                                    <div className="flex gap-2 flex-wrap">
                                        {FOLDER_ICONS.map(icon => (
                                            <button
                                                type="button"
                                                key={icon}
                                                onClick={() => setFolderData({ ...folderData, icon })}
                                                aria-label={icon}
                                                className={`w-10 h-10 rounded-xl flex items-center justify-center cursor-pointer ${folderData.icon === icon ? 'bg-primary text-white shadow-sm' : 'tactile-btn text-gray-600 dark:text-gray-300'}`}
                                            >
                                                <span className="material-symbols-outlined text-[20px]">{icon}</span>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>
                            <div className="flex justify-end gap-2.5 mt-6">
                                <button
                                    type="button"
                                    onClick={() => setShowModal(false)}
                                    className="tactile-btn px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-200 rounded-2xl cursor-pointer"
                                >
                                    {t('common.cancel')}
                                </button>
                                <button
                                    type="button"
                                    onClick={handleSave}
                                    className="tactile-btn-primary px-4 py-2 text-sm font-semibold text-white rounded-2xl cursor-pointer"
                                >
                                    {editingFolder ? t('common.saveChanges') : t('common.create')}
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default Folders;
