import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import ReactQuill from 'react-quill-new';
import 'react-quill-new/dist/quill.snow.css';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { noteService } from '../services/noteService';
import { tagService } from '../services/tagService';
import { folderService } from '../services/folderService';
import type { Note, Tag, Folder, UpdateNoteRequest } from '../types';
import { useToast } from '../hooks/useToast';
import { useConfirmModal } from './ConfirmModal';
import { useI18n } from '../i18n/I18nContext';
import { getNoteWeather } from '../lib/weather';
import { WeatherIcon } from './ui/WeatherIcon';

const NoteDetail = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const { t, formatDate, errorText } = useI18n();
    const { showSuccess, showError } = useToast();
    const { confirm, ConfirmModal } = useConfirmModal();
    const [note, setNote] = useState<Note | null>(null);
    const [tags, setTags] = useState<Tag[]>([]);
    const [folders, setFolders] = useState<Folder[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isEditing, setIsEditing] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [showMoveModal, setShowMoveModal] = useState(false);
    const [isUploading, setIsUploading] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Edit state
    const [editTitle, setEditTitle] = useState('');
    const [editContent, setEditContent] = useState('');
    const [editTags, setEditTags] = useState<string[]>([]);

    useEffect(() => {
        loadData();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id]);

    const loadData = async () => {
        if (!id) return;
        try {
            const [noteData, tagsData, foldersData] = await Promise.all([
                noteService.getById(id),
                tagService.getAll(),
                folderService.getAll()
            ]);
            setNote(noteData);
            setTags(tagsData || []);
            setFolders(foldersData || []);
            setEditTitle(noteData.title);
            setEditContent(noteData.content || '');
            setEditTags(noteData.tags?.map(tag => tag.id) || []);
        } catch (error) {
            console.error('Failed to load note:', error);
            showError(errorText(error) || t('note.failedLoad'));
        } finally {
            setIsLoading(false);
        }
    };

    const handleSave = async () => {
        if (!id || !editTitle.trim()) {
            showError(t('note.titleRequired'));
            return;
        }
        setIsSaving(true);

        try {
            const updateData: UpdateNoteRequest = {
                title: editTitle.trim(),
                content: editContent,
                tag_ids: editTags,
            };
            const updated = await noteService.update(id, updateData);
            setNote(updated);
            setIsEditing(false);
            showSuccess(t('note.saved'));
        } catch (error) {
            showError(errorText(error) || t('note.failedSave'));
        } finally {
            setIsSaving(false);
        }
    };

    const handleDelete = async () => {
        if (!id || !note) return;

        const confirmed = await confirm({
            title: t('note.deleteTitle'),
            message: t('note.deleteMessage', { title: note.title }),
            confirmText: t('common.delete'),
            cancelText: t('common.cancel'),
            type: 'danger',
        });

        if (!confirmed) return;

        try {
            await noteService.delete(id);
            showSuccess(t('note.deleted'));
            navigate('/dashboard');
        } catch (error) {
            showError(errorText(error) || t('note.failedDelete'));
        }
    };

    const handleTogglePin = async () => {
        if (!id || !note) return;
        try {
            const updated = await noteService.update(id, { is_pinned: !note.is_pinned });
            setNote(updated);
            showSuccess(note.is_pinned ? t('note.unpinnedToast') : t('note.pinnedToast'));
        } catch (error) {
            showError(errorText(error) || t('note.failedPin'));
        }
    };

    const handleMoveToFolder = async (folderId: string | null) => {
        if (!id) return;
        try {
            // '' detaches the note; omitting the field would mean "no change".
            const updated = await noteService.update(id, { folder_id: folderId ?? '' });
            setNote(updated);
            setShowMoveModal(false);
            const folderName = folderId
                ? folders.find(f => f.id === folderId)?.name
                : t('note.noFolder');
            showSuccess(t('note.moved', { name: folderName ?? t('note.noFolder') }));
        } catch (error) {
            showError(errorText(error) || t('note.failedMove'));
        }
    };

    const handleAttachmentPicked = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file || !id) return;

        setIsUploading(true);
        try {
            await noteService.uploadImage(id, file);
            await loadData();
            showSuccess(t('note.attachmentAdded'));
        } catch (error) {
            showError(errorText(error) || t('note.failedUpload'));
        } finally {
            setIsUploading(false);
        }
    };

    const toggleTag = (tagId: string) => {
        setEditTags(prev =>
            prev.includes(tagId)
                ? prev.filter(item => item !== tagId)
                : [...prev, tagId]
        );
    };

    const quillModules = {
        toolbar: [
            [{ 'header': [1, 2, 3, false] }],
            ['bold', 'italic', 'underline', 'strike'],
            [{ 'list': 'ordered' }, { 'list': 'bullet' }],
            ['blockquote', 'code-block'],
            ['link'],
            ['clean']
        ],
    };

    if (isLoading) {
        return (
            <div className="flex-1 flex items-center justify-center">
                <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary"></div>
            </div>
        );
    }

    if (!note) {
        return (
            <div className="flex-1 flex flex-col items-center justify-center">
                <span className="material-symbols-outlined text-[64px] text-gray-300 dark:text-gray-600 mb-4">error</span>
                <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">{t('note.notFound')}</h3>
                <Link to="/dashboard" className="text-primary hover:text-primary/80">{t('note.goBack')}</Link>
            </div>
        );
    }

    return (
        <div className="flex-1 overflow-y-auto p-4 md:p-8">
            <ConfirmModal />
            <div className="mx-auto flex max-w-4xl flex-col gap-6">
                {/* Header */}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <Link className="flex items-center gap-2 text-sm font-medium text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white transition-colors" to="/dashboard">
                        <span className="material-symbols-outlined text-[20px]">arrow_back</span>
                        {t('note.backToNotes')}
                    </Link>
                    <div className="flex flex-wrap items-center gap-2">
                        {!isEditing ? (
                            <>
                                <button
                                    onClick={handleTogglePin}
                                    className={`p-2 rounded-lg transition-colors cursor-pointer ${note.is_pinned ? 'text-primary bg-primary/10' : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-white/5'}`}
                                    title={note.is_pinned ? t('note.unpin') : t('note.pin')}
                                >
                                    <span className={`material-symbols-outlined ${note.is_pinned ? 'fill-1' : ''}`}>push_pin</span>
                                </button>
                                <button
                                    onClick={() => setShowMoveModal(true)}
                                    className="p-2 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
                                    title={t('note.moveToFolder')}
                                >
                                    <span className="material-symbols-outlined">drive_file_move</span>
                                </button>
                                <button
                                    onClick={() => setIsEditing(true)}
                                    className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-gray-600 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 dark:bg-card-dark dark:border-border-dark dark:text-gray-300 dark:hover:bg-white/5 transition-all cursor-pointer"
                                >
                                    <span className="material-symbols-outlined text-[18px]">edit</span>
                                    {t('note.edit')}
                                </button>
                                <button
                                    onClick={handleDelete}
                                    className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-red-600 bg-white border border-red-200 rounded-lg hover:bg-red-50 dark:bg-card-dark dark:border-red-900/40 dark:text-red-400 dark:hover:bg-red-900/20 transition-all cursor-pointer"
                                >
                                    <span className="material-symbols-outlined text-[18px]">delete</span>
                                    {t('note.delete')}
                                </button>
                            </>
                        ) : (
                            <>
                                <button
                                    onClick={() => {
                                        setIsEditing(false);
                                        setEditTitle(note.title);
                                        setEditContent(note.content || '');
                                        setEditTags(note.tags?.map(tag => tag.id) || []);
                                    }}
                                    className="px-4 py-2 text-sm font-medium text-gray-600 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 dark:bg-card-dark dark:border-border-dark dark:text-gray-300 dark:hover:bg-white/5 transition-all cursor-pointer"
                                >
                                    {t('common.cancel')}
                                </button>
                                <button
                                    onClick={handleSave}
                                    disabled={isSaving}
                                    className="flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-primary rounded-lg shadow-sm hover:bg-primary/90 transition-all cursor-pointer disabled:opacity-50"
                                >
                                    {isSaving ? (
                                        <span className="animate-spin rounded-full h-4 w-4 border-t-2 border-b-2 border-white"></span>
                                    ) : (
                                        <span className="material-symbols-outlined text-[18px]">save</span>
                                    )}
                                    {t('note.save')}
                                </button>
                            </>
                        )}
                    </div>
                </div>

                {/* Note Content */}
                <div className="flex flex-col rounded-xl border border-border-light bg-card-light shadow-sm dark:border-border-dark dark:bg-card-dark overflow-hidden">
                    <div className="p-4 md:p-8 flex flex-col gap-4 border-b border-border-light dark:border-border-dark">
                        {isEditing ? (
                            <input
                                className="w-full bg-transparent p-0 text-2xl md:text-3xl font-bold text-gray-900 placeholder-gray-400 focus:ring-0 dark:text-white dark:placeholder-gray-500 border-none outline-none"
                                value={editTitle}
                                onChange={(e) => setEditTitle(e.target.value)}
                                placeholder={t('note.titlePlaceholder')}
                            />
                        ) : (
                            <div className="flex items-start justify-between gap-3">
                                <h1 className="text-2xl md:text-3xl font-bold text-gray-900 dark:text-white">{note.title}</h1>
                                {note.is_pinned && (
                                    <span className="material-symbols-outlined text-primary fill-1">push_pin</span>
                                )}
                            </div>
                        )}

                        <div className="flex flex-wrap items-center gap-3 text-sm text-gray-500 dark:text-gray-400">
                            <span className="flex items-center gap-1">
                                <span className="material-symbols-outlined text-[16px]">schedule</span>
                                {formatDate(note.updated_at, {
                                    year: 'numeric',
                                    month: 'long',
                                    day: 'numeric',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                })}
                            </span>
                            {note.folder && (
                                <Link to={`/folders/${note.folder.id}`} className="flex items-center gap-1 hover:text-primary transition-colors">
                                    <span className="material-symbols-outlined text-[16px]">folder</span>
                                    {note.folder.name}
                                </Link>
                            )}
                            {(() => {
                                const w = getNoteWeather(note.id);
                                if (!w) return null;
                                return (
                                    <span className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-sky-300/60 bg-sky-50/80 px-2.5 py-0.5 text-xs font-medium text-sky-700 dark:border-sky-400/30 dark:bg-sky-900/30 dark:text-sky-200">
                                        <WeatherIcon kind={w.kind} size={16} />
                                        <span>{w.conditionText} {w.temperatureC}°C</span>
                                        <span className="opacity-75">· {w.city}</span>
                                    </span>
                                );
                            })()}
                        </div>

                        {/* Tags */}
                        <div className="flex flex-wrap gap-2">
                            {isEditing ? (
                                tags.map(tag => (
                                    <button
                                        key={tag.id}
                                        onClick={() => toggleTag(tag.id)}
                                        className={`px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${editTags.includes(tag.id)
                                            ? 'bg-primary text-white'
                                            : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-400'
                                            }`}
                                    >
                                        {tag.name}
                                    </button>
                                ))
                            ) : (
                                note.tags?.map(tag => (
                                    <span key={tag.id} className="px-3 py-1 rounded-full text-xs font-medium bg-primary/10 text-primary">
                                        {tag.name}
                                    </span>
                                ))
                            )}
                        </div>
                    </div>

                    {/* Content */}
                    <div className="min-h-[300px] md:min-h-[400px] p-4 md:p-8">
                        {isEditing ? (
                            <ReactQuill
                                theme="snow"
                                value={editContent}
                                onChange={setEditContent}
                                modules={quillModules}
                                className="h-[350px] [&_.ql-container]:font-sans [&_.ql-editor]:min-h-[300px]"
                            />
                        ) : (
                            <div className="prose prose-gray dark:prose-invert max-w-none">
                                {note.content?.startsWith('<') ? (
                                    <div dangerouslySetInnerHTML={{ __html: note.content }} />
                                ) : (
                                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                        {note.content || '*No content*'}
                                    </ReactMarkdown>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Attachments */}
                    <div className="p-4 md:p-8 border-t border-border-light dark:border-border-dark">
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400">{t('note.attachments')}</h3>
                            <button
                                onClick={() => fileInputRef.current?.click()}
                                disabled={isUploading}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 dark:border-border-dark px-3 py-1.5 text-xs font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/5 disabled:opacity-50 cursor-pointer"
                            >
                                {isUploading ? (
                                    <span className="animate-spin rounded-full h-3.5 w-3.5 border-t-2 border-b-2 border-primary"></span>
                                ) : (
                                    <span className="material-symbols-outlined text-[16px]">add_photo_alternate</span>
                                )}
                                {t('note.addImage')}
                            </button>
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={handleAttachmentPicked}
                            />
                        </div>
                        {note.images && note.images.length > 0 ? (
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                {note.images.map(image => (
                                    <div key={image.id} className="rounded-lg overflow-hidden border border-border-light dark:border-border-dark">
                                        <img src={image.image_url} alt={t('note.attachments')} className="w-full h-24 object-cover" />
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p className="text-sm text-gray-400 dark:text-gray-500">{t('note.noImages')}</p>
                        )}
                    </div>
                </div>

                {/* Move to Folder Modal */}
                {showMoveModal && (
                    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                        <div className="bg-white dark:bg-card-dark rounded-xl p-6 w-full max-w-md shadow-2xl">
                            <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-4">{t('note.moveToFolder')}</h3>
                            <div className="flex flex-col gap-2 max-h-64 overflow-y-auto">
                                <button
                                    onClick={() => handleMoveToFolder(null)}
                                    className={`flex items-center gap-3 p-3 rounded-lg text-left transition-colors cursor-pointer ${!note.folder_id ? 'bg-primary/10 text-primary' : 'hover:bg-gray-100 dark:hover:bg-white/5 text-gray-700 dark:text-gray-300'}`}
                                >
                                    <span className="material-symbols-outlined">folder_off</span>
                                    <span>{t('note.noFolder')}</span>
                                </button>
                                {folders.map(folder => (
                                    <button
                                        key={folder.id}
                                        onClick={() => handleMoveToFolder(folder.id)}
                                        className={`flex items-center gap-3 p-3 rounded-lg text-left transition-colors cursor-pointer ${note.folder_id === folder.id ? 'bg-primary/10 text-primary' : 'hover:bg-gray-100 dark:hover:bg-white/5 text-gray-700 dark:text-gray-300'}`}
                                    >
                                        <span className="material-symbols-outlined">folder</span>
                                        <span>{folder.name}</span>
                                    </button>
                                ))}
                            </div>
                            <div className="flex justify-end mt-4">
                                <button
                                    onClick={() => setShowMoveModal(false)}
                                    className="px-4 py-2 text-sm font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/5 rounded-lg cursor-pointer"
                                >
                                    {t('common.cancel')}
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default NoteDetail;
