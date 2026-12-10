import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { noteService } from '../services/noteService';
import { tagService } from '../services/tagService';
import { folderService } from '../services/folderService';
import type { CreateNoteRequest, Tag, Folder } from '../types';
import { useToast } from '../hooks/useToast';
import { useI18n } from '../i18n/I18nContext';
import { scheduleNoteReminder } from '../lib/reminders';
import {
    fetchCurrentWeather,
    readCachedWeather,
    saveNoteWeather,
    type WeatherSnapshot,
} from '../lib/weather';
import { WeatherIcon } from './ui/WeatherIcon';
import { SelectMenu } from './ui/SelectMenu';

function defaultRemindLocalValue(): string {
    const d = new Date(Date.now() + 60 * 60 * 1000);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const CreateNote = () => {
    const navigate = useNavigate();
    const { t, errorText } = useI18n();
    const { showSuccess, showError } = useToast();
    const [title, setTitle] = useState('');
    const [content, setContent] = useState('');
    const [isPinned, setIsPinned] = useState(false);
    const [selectedTags, setSelectedTags] = useState<string[]>([]);
    const [selectedFolderId, setSelectedFolderId] = useState<string>('');
    const [tags, setTags] = useState<Tag[]>([]);
    const [folders, setFolders] = useState<Folder[]>([]);
    const [newTagName, setNewTagName] = useState('');
    const [noteMode, setNoteMode] = useState<'note' | 'memo'>('note');
    const [remindAt, setRemindAt] = useState(() => defaultRemindLocalValue());
    const [weather, setWeather] = useState<WeatherSnapshot | null>(() => readCachedWeather());
    const [attachWeather, setAttachWeather] = useState(true);
    const [loadingWeather, setLoadingWeather] = useState(false);
    const [isLoading, setIsLoading] = useState(false);

    useEffect(() => {
        loadData();
        let cancelled = false;
        void (async () => {
            setLoadingWeather(true);
            try {
                const w = await fetchCurrentWeather();
                if (!cancelled) setWeather(w);
            } catch {
                // ignore when offline
            } finally {
                if (!cancelled) setLoadingWeather(false);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, []);

    const handleRefreshWeather = async () => {
        if (loadingWeather) return;
        setLoadingWeather(true);
        try {
            const w = await fetchCurrentWeather(true);
            setWeather(w);
            setAttachWeather(true);
        } catch {
            showError('获取定位或天气失败');
        } finally {
            setLoadingWeather(false);
        }
    };

    const loadData = async () => {
        try {
            const [tagsRes, foldersRes] = await Promise.all([
                tagService.getAll(),
                folderService.getAll()
            ]);
            setTags(tagsRes || []);
            setFolders(foldersRes || []);
        } catch (error) {
            console.error('Failed to load data:', error);
        }
    };

    const handleSave = async () => {
        if (!title.trim()) {
            showError(t('note.titleRequired'));
            return;
        }

        setIsLoading(true);

        try {
            const noteData: CreateNoteRequest = {
                title: title.trim(),
                content: content || undefined,
                is_pinned: isPinned,
                tag_ids: selectedTags.length > 0 ? selectedTags : undefined,
                folder_id: selectedFolderId || undefined,
            };

            const created = await noteService.create(noteData);
            if (noteMode === 'memo' && remindAt) {
                await scheduleNoteReminder(created.id, created.title, new Date(remindAt).toISOString());
            }
            if (attachWeather && weather) {
                saveNoteWeather(created.id, weather);
            }
            showSuccess(noteMode === 'memo' ? '备忘录与提醒已设置' : t('create.created'));
            navigate('/dashboard');
        } catch (error) {
            showError(errorText(error) || t('note.failedSave'));
        } finally {
            setIsLoading(false);
        }
    };

    const handleAddTag = async () => {
        if (!newTagName.trim()) return;

        try {
            const newTag = await tagService.create({ name: newTagName.trim() });
            setTags([...tags, newTag]);
            setSelectedTags([...selectedTags, newTag.id]);
            setNewTagName('');
            showSuccess(t('create.tagCreated'));
        } catch (error) {
            showError(errorText(error) || t('create.failedTag'));
        }
    };

    const toggleTag = (tagId: string) => {
        setSelectedTags(prev =>
            prev.includes(tagId)
                ? prev.filter(item => item !== tagId)
                : [...prev, tagId]
        );
    };

    return (
        <div className="flex-1 overflow-y-auto p-3 sm:p-5 md:p-6">
            <div className="mx-auto flex max-w-4xl flex-col gap-4">
                <div className="flex items-center justify-between gap-2">
                    <Link className="flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-primary dark:text-gray-300 dark:hover:text-white transition-colors" to="/dashboard">
                        <span className="material-symbols-outlined text-[20px]">arrow_back</span>
                        {t('note.backToNotes')}
                    </Link>
                    <div className="flex items-center gap-2">
                        <Link to="/dashboard" className="px-3.5 py-2 text-xs sm:text-sm font-medium text-gray-600 bg-white/80 border border-purple-200/70 rounded-xl hover:bg-white dark:bg-[#241E4E]/80 dark:border-white/15 dark:text-gray-200 dark:hover:bg-[#2d2560] transition-all cursor-pointer">
                            {t('common.cancel')}
                        </Link>
                        <button
                            onClick={handleSave}
                            disabled={isLoading}
                            className="flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-primary rounded-lg shadow-sm hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 dark:focus:ring-offset-background-dark transition-all cursor-pointer disabled:opacity-50"
                        >
                            {isLoading ? (
                                <span className="animate-spin rounded-full h-4 w-4 border-t-2 border-b-2 border-white"></span>
                            ) : (
                                <span className="material-symbols-outlined text-[18px]">save</span>
                            )}
                            {t('create.saveNote')}
                        </button>
                    </div>
                </div>

                <div className="flex flex-col rounded-xl border border-border-light bg-card-light shadow-sm dark:border-border-dark dark:bg-card-dark overflow-hidden">
                    <div className="p-4 md:p-8 flex flex-col gap-6 border-b border-border-light dark:border-border-dark">
                        <div className="flex items-start gap-4">
                            <div className="flex-1">
                                <label className="sr-only" htmlFor="note-title">{t('note.titlePlaceholder')}</label>
                                <input
                                    className="w-full bg-transparent p-0 text-2xl md:text-3xl font-bold text-gray-900 placeholder-gray-400 focus:ring-0 dark:text-white dark:placeholder-gray-500 border-none outline-none ring-0"
                                    id="note-title"
                                    placeholder={t('note.titlePlaceholder')}
                                    type="text"
                                    value={title}
                                    onChange={(e) => setTitle(e.target.value)}
                                />
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                                {weather ? (
                                    <button
                                        type="button"
                                        onClick={() => setAttachWeather((v) => !v)}
                                        title={attachWeather ? '已开启：保存时记录当前天气（点击取消）' : '已关闭：点击附带当前天气'}
                                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-all cursor-pointer ${
                                            attachWeather
                                                ? 'border-sky-300/70 bg-sky-50/90 text-sky-700 dark:border-sky-400/30 dark:bg-sky-900/30 dark:text-sky-200'
                                                : 'border-border-light bg-gray-100/70 text-gray-400 dark:border-white/10 dark:bg-white/5 opacity-60'
                                        }`}
                                    >
                                        <WeatherIcon kind={weather.kind} size={18} />
                                        <span>{weather.conditionText}</span>
                                        <span>{weather.temperatureC}°C</span>
                                        <span className="hidden sm:inline text-[11px] opacity-75">· {weather.city}</span>
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() => void handleRefreshWeather()}
                                        className="inline-flex items-center gap-1 rounded-full border border-border-light dark:border-white/15 px-2.5 py-1 text-xs text-gray-500 hover:text-primary cursor-pointer"
                                    >
                                        <span className="material-symbols-outlined text-[15px]">
                                            {loadingWeather ? 'progress_activity' : 'my_location'}
                                        </span>
                                        <span>{loadingWeather ? '定位中...' : '获取天气'}</span>
                                    </button>
                                )}
                                <button
                                    aria-label={isPinned ? t('note.unpin') : t('note.pin')}
                                    onClick={() => setIsPinned(!isPinned)}
                                    className={`group flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border transition-all cursor-pointer ${isPinned
                                        ? 'border-primary bg-primary/10 text-primary'
                                        : 'border-transparent hover:border-gray-200 dark:hover:border-border-dark hover:bg-gray-50 dark:hover:bg-white/5'
                                        }`}
                                >
                                    <span className={`material-symbols-outlined text-[24px] ${isPinned ? 'fill-1' : 'text-gray-400 group-hover:text-primary dark:text-gray-500'}`}>push_pin</span>
                                </button>
                            </div>
                        </div>

                        {/* Note vs Memo Reminder */}
                        <div className="flex flex-wrap items-center gap-3">
                            <div className="inline-flex rounded-xl bg-purple-100/70 dark:bg-white/10 p-0.5 text-xs">
                                <button
                                    type="button"
                                    onClick={() => setNoteMode('note')}
                                    className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-medium transition-colors cursor-pointer ${
                                        noteMode === 'note'
                                            ? 'bg-primary text-white shadow-sm'
                                            : 'text-gray-600 dark:text-gray-300'
                                    }`}
                                >
                                    <span className="material-symbols-outlined text-[14px]">edit_note</span>
                                    <span>普通笔记</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setNoteMode('memo')}
                                    className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-medium transition-colors cursor-pointer ${
                                        noteMode === 'memo'
                                            ? 'bg-primary text-white shadow-sm'
                                            : 'text-gray-600 dark:text-gray-300'
                                    }`}
                                >
                                    <span className="material-symbols-outlined text-[14px]">alarm</span>
                                    <span>备忘录提醒</span>
                                </button>
                            </div>
                            {noteMode === 'memo' && (
                                <input
                                    type="datetime-local"
                                    value={remindAt}
                                    onChange={(e) => setRemindAt(e.target.value)}
                                    className="rounded-xl border border-primary/40 bg-primary/5 dark:bg-[#241E4E]/80 px-3 py-1.5 text-xs text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-primary"
                                />
                            )}
                        </div>

                        {/* Folder Selection */}
                        <div className="flex items-center gap-2">
                            <span className="material-symbols-outlined text-primary/70 text-[18px]">folder</span>
                            <SelectMenu
                                compact
                                ariaLabel={t('note.noFolder')}
                                value={selectedFolderId}
                                onChange={setSelectedFolderId}
                                options={[
                                    { value: '', label: t('note.noFolder') },
                                    ...folders.map((folder) => ({ value: folder.id, label: folder.name })),
                                ]}
                                className="min-w-[160px]"
                            />
                        </div>

                        {/* Tags */}
                        <div className="flex flex-col gap-2.5">
                            <div className="flex items-center gap-2">
                                <span className="material-symbols-outlined text-primary/70 text-[18px]">label</span>
                                <span className="text-xs font-medium text-gray-500 dark:text-gray-400">{t('common.tags')}</span>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {tags.map(tag => (
                                    <button
                                        key={tag.id}
                                        onClick={() => toggleTag(tag.id)}
                                        className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${selectedTags.includes(tag.id)
                                            ? 'bg-primary text-white shadow-xs'
                                            : 'bg-purple-50/80 text-gray-600 border border-purple-200/60 hover:bg-purple-100/70 dark:bg-white/10 dark:border-white/10 dark:text-gray-300 dark:hover:bg-white/15'
                                            }`}
                                    >
                                        {tag.name}
                                    </button>
                                ))}
                                <div className="flex items-center gap-1">
                                    <input
                                        className="bg-white/80 dark:bg-[#241E4E]/80 border border-purple-200/60 dark:border-white/15 rounded-full px-3 py-1.5 text-xs text-gray-700 dark:text-gray-200 placeholder-gray-400 focus:ring-2 focus:ring-primary outline-none w-28"
                                        placeholder={t('create.tagPlaceholder')}
                                        type="text"
                                        value={newTagName}
                                        onChange={(e) => setNewTagName(e.target.value)}
                                        onKeyDown={(e) => e.key === 'Enter' && handleAddTag()}
                                    />
                                    {newTagName && (
                                        <button onClick={handleAddTag} className="text-primary hover:text-primary/80 cursor-pointer" title={t('tags.createFirst')}>
                                            <span className="material-symbols-outlined text-[20px]">add_circle</span>
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Clean Markdown / Plain Text Editor */}
                    <div className="p-4 md:p-6">
                        <textarea
                            value={content}
                            onChange={(e) => setContent(e.target.value)}
                            placeholder={t('create.editorPlaceholder')}
                            rows={14}
                            className="w-full min-h-[280px] md:min-h-[360px] resize-y rounded-2xl border border-purple-200/60 dark:border-white/15 bg-white/60 dark:bg-[#171236]/60 p-4 text-sm leading-relaxed text-gray-800 dark:text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-primary/60"
                        />
                    </div>
                </div>
            </div>
        </div>
    );
};

export default CreateNote;
