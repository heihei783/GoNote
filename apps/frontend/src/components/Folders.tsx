import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { folderService } from '../services/folderService';
import type { Folder, CreateFolderRequest } from '../types';
import { useToast } from '../hooks/useToast';
import { useConfirmModal } from './ConfirmModal';
import { useI18n } from '../i18n/I18nContext';

const FOLDER_COLORS = ['orange', 'pink', 'emerald', 'indigo', 'amber', 'blue', 'purple', 'green'];
const FOLDER_ICONS = ['work', 'face', 'attach_money', 'book', 'restaurant', 'inventory_2', 'school', 'fitness_center'];

const Folders = () => {
    const { t, noteCount, errorText } = useI18n();
    const { showSuccess, showError } = useToast();
    const { confirm, ConfirmModal } = useConfirmModal();
    const [folders, setFolders] = useState<Folder[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [editingFolder, setEditingFolder] = useState<Folder | null>(null);
    const [folderData, setFolderData] = useState<CreateFolderRequest>({
        name: '',
        description: '',
        icon: 'folder',
        color: 'blue'
    });

    const loadFolders = useCallback(async () => {
        try {
            const data = await folderService.getAll();
            setFolders(data || []);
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

    const openEditModal = (folder: Folder, e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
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
        if (!folderData.name.trim()) {
            showError(t('folders.nameRequired'));
            return;
        }

        try {
            if (editingFolder) {
                const updated = await folderService.update(editingFolder.id, folderData);
                setFolders(folders.map(f => f.id === editingFolder.id ? updated : f));
                showSuccess(t('folders.updated'));
            } else {
                const created = await folderService.create(folderData);
                setFolders([...folders, created]);
                showSuccess(t('folders.created'));
            }
            setShowModal(false);
        } catch (error) {
            showError(errorText(error) || (editingFolder ? t('folders.failedUpdate') : t('folders.failedCreate')));
        }
    };

    const handleDelete = async (folder: Folder, e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();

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
        const colors: Record<string, { bg: string; text: string; accent: string }> = {
            orange: { bg: 'bg-orange-100 dark:bg-orange-900/30', text: 'text-orange-600 dark:text-orange-400', accent: 'bg-orange-500' },
            pink: { bg: 'bg-pink-100 dark:bg-pink-900/30', text: 'text-pink-600 dark:text-pink-400', accent: 'bg-pink-500' },
            emerald: { bg: 'bg-emerald-100 dark:bg-emerald-900/30', text: 'text-emerald-600 dark:text-emerald-400', accent: 'bg-emerald-500' },
            indigo: { bg: 'bg-indigo-100 dark:bg-indigo-900/30', text: 'text-indigo-600 dark:text-indigo-400', accent: 'bg-indigo-500' },
            amber: { bg: 'bg-amber-100 dark:bg-amber-900/30', text: 'text-amber-600 dark:text-amber-400', accent: 'bg-amber-500' },
            blue: { bg: 'bg-blue-100 dark:bg-blue-900/30', text: 'text-blue-600 dark:text-blue-400', accent: 'bg-blue-500' },
            purple: { bg: 'bg-purple-100 dark:bg-purple-900/30', text: 'text-purple-600 dark:text-purple-400', accent: 'bg-purple-500' },
            green: { bg: 'bg-green-100 dark:bg-green-900/30', text: 'text-green-600 dark:text-green-400', accent: 'bg-green-500' },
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
                        className="flex items-center justify-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs sm:text-sm font-semibold text-white shadow-sm hover:bg-primary/90 transition-all cursor-pointer shrink-0"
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
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
                        {folders.map(folder => {
                            const colorClasses = getColorClasses(folder.color);
                            return (
                                <Link
                                    key={folder.id}
                                    to={`/folders/${folder.id}`}
                                    className="group relative flex flex-col h-full rounded-2xl border border-pink-200/60 bg-white/85 p-3 shadow-sm transition-all hover:shadow-md hover:-translate-y-0.5 dark:border-border-dark dark:bg-card-dark/90 backdrop-blur-sm"
                                >
                                    <div className="absolute right-2 top-2 opacity-100 md:opacity-0 transition-opacity md:group-hover:opacity-100 flex gap-0.5">
                                        <button
                                            onClick={(e) => openEditModal(folder, e)}
                                            className="rounded-full p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-white/10 dark:hover:text-gray-200 cursor-pointer"
                                            title={t('common.edit')}
                                        >
                                            <span className="material-symbols-outlined text-[15px]">edit</span>
                                        </button>
                                        <button
                                            onClick={(e) => handleDelete(folder, e)}
                                            className="rounded-full p-1 text-gray-400 hover:bg-red-100 hover:text-red-600 dark:hover:bg-red-900/20 dark:hover:text-red-400 cursor-pointer"
                                            title={t('common.delete')}
                                        >
                                            <span className="material-symbols-outlined text-[15px]">delete</span>
                                        </button>
                                    </div>
                                    <div className="mb-2 flex items-start justify-between">
                                        <div className={`flex h-8 w-8 items-center justify-center rounded-lg ${colorClasses.bg} ${colorClasses.text}`}>
                                            <span className="material-symbols-outlined text-[18px]">{folder.icon || 'folder'}</span>
                                        </div>
                                    </div>
                                    <div className="flex flex-col flex-1 min-w-0">
                                        <h3 className="text-sm font-semibold text-gray-900 dark:text-white truncate">{folder.name}</h3>
                                        <p className="text-[11px] text-gray-500 dark:text-gray-400 line-clamp-1 mt-0.5">{folder.description || t('common.noDescription')}</p>
                                    </div>
                                    <div className="mt-2 pt-2 border-t border-border-light dark:border-border-dark flex items-center justify-between text-[10px] text-gray-500 dark:text-gray-400">
                                        <span>{noteCount(folder.note_count)}</span>
                                    </div>
                                    <div className={`absolute bottom-0 left-0 h-0.5 ${colorClasses.accent} w-full rounded-b-2xl opacity-0 group-hover:opacity-100 transition-opacity`}></div>
                                </Link>
                            );
                        })}
                    </div>
                )}

                {/* Create/Edit Modal */}
                {showModal && (
                    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                        <div className="bg-white dark:bg-card-dark rounded-xl p-6 w-full max-w-md shadow-2xl max-h-[85vh] overflow-y-auto">
                            <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-4">
                                {editingFolder ? t('folders.modalEdit') : t('folders.modalCreate')}
                            </h3>
                            <div className="flex flex-col gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{t('folders.name')}</label>
                                    <input
                                        type="text"
                                        value={folderData.name}
                                        onChange={(e) => setFolderData({ ...folderData, name: e.target.value })}
                                        className="w-full rounded-lg border border-gray-300 dark:border-border-dark bg-gray-50 dark:bg-[#282839] px-3 py-2 text-gray-900 dark:text-white focus:ring-2 focus:ring-primary focus:border-transparent"
                                        placeholder={t('folders.namePlaceholder')}
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{t('folders.description')}</label>
                                    <textarea
                                        value={folderData.description || ''}
                                        onChange={(e) => setFolderData({ ...folderData, description: e.target.value })}
                                        className="w-full rounded-lg border border-gray-300 dark:border-border-dark bg-gray-50 dark:bg-[#282839] px-3 py-2 text-gray-900 dark:text-white focus:ring-2 focus:ring-primary focus:border-transparent"
                                        placeholder={t('folders.descriptionPlaceholder')}
                                        rows={2}
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">{t('folders.color')}</label>
                                    <div className="flex gap-2 flex-wrap">
                                        {FOLDER_COLORS.map(color => (
                                            <button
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
                                                key={icon}
                                                onClick={() => setFolderData({ ...folderData, icon })}
                                                aria-label={icon}
                                                className={`w-10 h-10 rounded-lg flex items-center justify-center cursor-pointer ${folderData.icon === icon ? 'bg-primary text-white' : 'bg-gray-100 dark:bg-[#282839] text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700'}`}
                                            >
                                                <span className="material-symbols-outlined text-[20px]">{icon}</span>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>
                            <div className="flex justify-end gap-3 mt-6">
                                <button
                                    onClick={() => setShowModal(false)}
                                    className="px-4 py-2 text-sm font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/5 rounded-lg cursor-pointer"
                                >
                                    {t('common.cancel')}
                                </button>
                                <button
                                    onClick={handleSave}
                                    className="px-4 py-2 text-sm font-semibold text-white bg-primary rounded-lg hover:bg-primary/90 cursor-pointer"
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
