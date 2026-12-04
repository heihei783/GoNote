import { useState, useEffect, useCallback } from 'react';
import { tagService } from '../services/tagService';
import type { Tag, CreateTagRequest } from '../types';
import { useToast } from '../hooks/useToast';
import { useConfirmModal } from './ConfirmModal';
import { useI18n } from '../i18n/I18nContext';

const TAG_COLORS = [
    { name: 'purple', bg: 'bg-purple-500' },
    { name: 'green', bg: 'bg-green-500' },
    { name: 'blue', bg: 'bg-blue-500' },
    { name: 'yellow', bg: 'bg-yellow-500' },
    { name: 'pink', bg: 'bg-pink-500' },
    { name: 'orange', bg: 'bg-orange-500' },
];

const Tags = () => {
    const { t, errorText } = useI18n();
    const { showSuccess, showError } = useToast();
    const { confirm, ConfirmModal } = useConfirmModal();
    const [tags, setTags] = useState<Tag[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [editingTag, setEditingTag] = useState<Tag | null>(null);
    const [tagData, setTagData] = useState<CreateTagRequest>({ name: '', color: 'purple' });

    const loadTags = useCallback(async () => {
        try {
            const data = await tagService.getAll();
            setTags(data || []);
        } catch (error) {
            console.error('Failed to load tags:', error);
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        loadTags();
    }, [loadTags]);

    const openCreateModal = () => {
        setEditingTag(null);
        setTagData({ name: '', color: 'purple' });
        setShowModal(true);
    };

    const openEditModal = (tag: Tag) => {
        setEditingTag(tag);
        setTagData({ name: tag.name, color: tag.color || 'purple' });
        setShowModal(true);
    };

    const handleSave = async () => {
        if (!tagData.name.trim()) {
            showError(t('tags.nameRequired'));
            return;
        }

        try {
            if (editingTag) {
                // In place: the rename keeps every note -> tag link intact.
                const updated = await tagService.update(editingTag.id, tagData);
                setTags(tags.map(t => t.id === editingTag.id ? updated : t));
                showSuccess(t('tags.updated'));
            } else {
                const created = await tagService.create(tagData);
                setTags([...tags, created]);
                showSuccess(t('tags.created'));
            }
            setShowModal(false);
        } catch (error) {
            showError(errorText(error) || (editingTag ? t('tags.failedUpdate') : t('tags.failedCreate')));
        }
    };

    const handleDelete = async (tag: Tag) => {
        const confirmed = await confirm({
            title: t('tags.deleteTitle'),
            message: t('tags.deleteMessage', { name: tag.name }),
            confirmText: t('common.delete'),
            cancelText: t('common.cancel'),
            type: 'danger',
        });

        if (!confirmed) return;

        try {
            await tagService.delete(tag.id);
            setTags(tags.filter(item => item.id !== tag.id));
            showSuccess(t('tags.deleted'));
        } catch (error) {
            showError(errorText(error) || t('tags.failedDelete'));
        }
    };

    const getTagColorClass = (color: string | undefined) => {
        const colors: Record<string, string> = {
            purple: 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400',
            green: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
            blue: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
            yellow: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400',
            pink: 'bg-pink-100 text-pink-700 dark:bg-pink-900/30 dark:text-pink-400',
            orange: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400',
        };
        return colors[color || 'purple'] || colors.purple;
    };

    if (isLoading) {
        return (
            <div className="flex-1 flex items-center justify-center">
                <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary"></div>
            </div>
        );
    }

    return (
        <div className="flex-1 overflow-y-auto p-4 md:p-8">
            <ConfirmModal />
            <div className="mx-auto flex max-w-4xl flex-col gap-6 md:gap-8">
                <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
                    <div>
                        <h2 className="text-2xl md:text-3xl font-bold tracking-tight text-gray-900 dark:text-white">{t('tags.title')}</h2>
                        <p className="mt-1 text-gray-500 dark:text-gray-400">{t('tags.subtitle')}</p>
                    </div>
                    <button
                        onClick={openCreateModal}
                        className="flex items-center justify-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-primary/90 transition-all cursor-pointer"
                    >
                        <span className="material-symbols-outlined text-[20px]">add</span>
                        <span>{t('tags.new')}</span>
                    </button>
                </div>

                {tags.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-16 text-center">
                        <span className="material-symbols-outlined text-[64px] text-gray-300 dark:text-gray-600 mb-4">label_off</span>
                        <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">{t('tags.emptyTitle')}</h3>
                        <p className="text-gray-500 dark:text-gray-400 mb-6">{t('tags.emptyBody')}</p>
                        <button
                            onClick={openCreateModal}
                            className="flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-primary/90"
                        >
                            <span className="material-symbols-outlined text-[20px]">add</span>
                            <span>{t('tags.createFirst')}</span>
                        </button>
                    </div>
                ) : (
                    <div className="flex flex-wrap gap-3">
                        {tags.map(tag => (
                            <div
                                key={tag.id}
                                className={`group inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg ${getTagColorClass(tag.color)} transition-all`}
                            >
                                <span className="material-symbols-outlined text-[20px]">label</span>
                                <span className="font-medium">{tag.name}</span>
                                <button
                                    onClick={() => openEditModal(tag)}
                                    className="ml-1 opacity-100 md:opacity-0 md:group-hover:opacity-100 hover:text-gray-800 dark:hover:text-white transition-all cursor-pointer"
                                    title={t('tags.editTitle')}
                                >
                                    <span className="material-symbols-outlined text-[16px]">edit</span>
                                </button>
                                <button
                                    onClick={() => handleDelete(tag)}
                                    className="opacity-100 md:opacity-0 md:group-hover:opacity-100 hover:text-red-600 dark:hover:text-red-400 transition-all cursor-pointer"
                                    title={t('common.delete')}
                                >
                                    <span className="material-symbols-outlined text-[16px]">close</span>
                                </button>
                            </div>
                        ))}
                    </div>
                )}

                {/* Create/Edit Modal */}
                {showModal && (
                    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                        <div className="bg-white dark:bg-card-dark rounded-xl p-6 w-full max-w-md shadow-2xl">
                            <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-4">
                                {editingTag ? t('tags.modalEdit') : t('tags.modalCreate')}
                            </h3>
                            <div className="flex flex-col gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{t('tags.name')}</label>
                                    <input
                                        type="text"
                                        value={tagData.name}
                                        onChange={(e) => setTagData({ ...tagData, name: e.target.value })}
                                        className="w-full rounded-lg border border-gray-300 dark:border-border-dark bg-gray-50 dark:bg-[#282839] px-3 py-2 text-gray-900 dark:text-white focus:ring-2 focus:ring-primary focus:border-transparent"
                                        placeholder={t('tags.namePlaceholder')}
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">{t('tags.color')}</label>
                                    <div className="flex gap-2">
                                        {TAG_COLORS.map(color => (
                                            <button
                                                key={color.name}
                                                onClick={() => setTagData({ ...tagData, color: color.name })}
                                                aria-label={color.name}
                                                className={`w-8 h-8 rounded-full ${color.bg} ${tagData.color === color.name ? 'ring-2 ring-offset-2 ring-primary' : ''} cursor-pointer`}
                                            />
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
                                    {editingTag ? t('common.saveChanges') : t('common.create')}
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default Tags;
