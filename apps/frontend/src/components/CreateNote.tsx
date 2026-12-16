import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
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
    const [searchParams] = useSearchParams();
    const { t, errorText } = useI18n();
    const { showSuccess, showError } = useToast();
    const [title, setTitle] = useState('');
    const [content, setContent] = useState('');
    const [isPinned, setIsPinned] = useState(false);
    const [selectedTags, setSelectedTags] = useState<string[]>([]);
    const [selectedFolderId, setSelectedFolderId] = useState<string>(() => searchParams.get('folderId') || '');
    const [tags, setTags] = useState<Tag[]>([]);
    const [folders, setFolders] = useState<Folder[]>([]);
    const [newTagName, setNewTagName] = useState('');
    const [noteMode, setNoteMode] = useState<'note' | 'memo'>('note');
    const [remindAt, setRemindAt] = useState(() => defaultRemindLocalValue());
    const [weather, setWeather] = useState<WeatherSnapshot | null>(() => readCachedWeather());
    const [attachWeather, setAttachWeather] = useState(true);
    const [loadingWeather, setLoadingWeather] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const titleInputRef = useRef<HTMLInputElement>(null);
    const contentInputRef = useRef<HTMLTextAreaElement>(null);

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
        const rawTitle = title || titleInputRef.current?.value || '';
        const rawContent = content || contentInputRef.current?.value || '';
        const trimmedTitle = rawTitle.trim();
        const trimmedContent = rawContent.trim();
        if (!trimmedTitle && !trimmedContent) {
            showError(t('note.titleRequired'));
            titleInputRef.current?.focus();
            return;
        }

        const firstLine = trimmedContent.split(/\r?\n/).find((line) => line.trim().length > 0)?.trim() || '';
        const finalTitle = trimmedTitle || (firstLine.length > 30 ? `${firstLine.slice(0, 30)}...` : firstLine) || '无标题笔记';

        setIsLoading(true);

        try {
            const noteData: CreateNoteRequest = {
                title: finalTitle,
                content: rawContent || undefined,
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
            navigate(searchParams.get('folderId') ? '/folders' : '/dashboard');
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
            <div className="mx-auto flex max-w-4xl flex-col gap-3">
                {/* Floating Liquid Glass Action Header */}
                <div className="liquid-glass-panel liquid-spring-in flex items-center justify-between gap-2 rounded-full px-3 py-2">
                    <Link
                        className="frosted-squircle-light flex items-center gap-1 rounded-full px-3 py-1.5 text-xs sm:text-sm font-medium text-gray-700 dark:text-gray-200"
                        to={selectedFolderId ? '/folders' : '/dashboard'}
                    >
                        <span className="material-symbols-outlined text-[18px]">arrow_back</span>
                        <span className="hidden sm:inline">{t('note.backToNotes')}</span>
                    </Link>
                    <div className="flex items-center gap-2">
                        <Link
                            to={selectedFolderId ? '/folders' : '/dashboard'}
                            className="tactile-btn rounded-full px-3.5 py-1.5 text-xs sm:text-sm font-medium text-gray-600 dark:text-gray-200 cursor-pointer"
                        >
                            {t('common.cancel')}
                        </Link>
                        <button
                            type="button"
                            onClick={handleSave}
                            disabled={isLoading}
                            className="tactile-btn-primary flex items-center gap-1.5 px-4 py-1.5 text-xs sm:text-sm font-semibold text-white rounded-full cursor-pointer disabled:opacity-50"
                        >
                            {isLoading ? (
                                <span className="animate-spin rounded-full h-4 w-4 border-t-2 border-b-2 border-white"></span>
                            ) : (
                                <span className="material-symbols-outlined text-[17px]">check</span>
                            )}
                            {t('create.saveNote')}
                        </button>
                    </div>
                </div>

                {/* Main Liquid Glass Writing Sheet */}
                <div className="liquid-glass-panel liquid-spring-in flex flex-col rounded-3xl overflow-hidden" style={{ animationDelay: '60ms' }}>
                    <div className="p-4 md:p-6 flex flex-col gap-3.5 border-b border-black/5 dark:border-white/10">
                        {/* Compact Mode Sliding Pill + Weather + Pin */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="relative inline-grid grid-cols-2 rounded-full bg-black/[0.06] dark:bg-white/10 p-1 text-xs">
                                <span
                                    aria-hidden="true"
                                    className="pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-full bg-white dark:bg-primary shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.34,1.45,0.64,1)]"
                                    style={{ transform: noteMode === 'memo' ? 'translateX(100%)' : 'translateX(0)' }}
                                />
                                <button
                                    type="button"
                                    onClick={() => setNoteMode('note')}
                                    className={`relative z-10 inline-flex items-center justify-center gap-1 rounded-full px-3 py-1 font-medium transition-colors cursor-pointer ${
                                        noteMode === 'note' ? 'text-gray-900 dark:text-white' : 'text-gray-500 dark:text-gray-300'
                                    }`}
                                >
                                    <span className="material-symbols-outlined text-[14px]">edit_note</span>
                                    <span>笔记</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setNoteMode('memo')}
                                    className={`relative z-10 inline-flex items-center justify-center gap-1 rounded-full px-3 py-1 font-medium transition-colors cursor-pointer ${
                                        noteMode === 'memo' ? 'text-gray-900 dark:text-white' : 'text-gray-500 dark:text-gray-300'
                                    }`}
                                >
                                    <span className="material-symbols-outlined text-[14px]">alarm</span>
                                    <span>备忘录</span>
                                </button>
                            </div>

                            <div className="flex items-center gap-1.5">
                                {weather ? (
                                    <button
                                        type="button"
                                        onClick={() => setAttachWeather((v) => !v)}
                                        title={attachWeather ? '已开启：保存时记录当前天气（点击取消）' : '已关闭：点击附带当前天气'}
                                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-all cursor-pointer ${
                                            attachWeather
                                                ? 'border-sky-300/70 bg-sky-50/90 text-sky-700 dark:border-sky-400/30 dark:bg-sky-900/30 dark:text-sky-200'
                                                : 'border-border-light bg-gray-100/70 text-gray-400 dark:border-white/10 dark:bg-white/5 opacity-60'
                                        }`}
                                    >
                                        <WeatherIcon kind={weather.kind} size={16} />
                                        <span>{weather.temperatureC}°C</span>
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() => void handleRefreshWeather()}
                                        className="inline-flex items-center gap-1 rounded-full border border-border-light dark:border-white/15 px-2.5 py-1 text-[11px] text-gray-500 hover:text-primary cursor-pointer"
                                    >
                                        <span className="material-symbols-outlined text-[14px]">
                                            {loadingWeather ? 'progress_activity' : 'my_location'}
                                        </span>
                                        <span>{loadingWeather ? '定位中' : '天气'}</span>
                                    </button>
                                )}
                                <button
                                    type="button"
                                    aria-label={isPinned ? t('note.unpin') : t('note.pin')}
                                    onClick={() => setIsPinned(!isPinned)}
                                    className={`frosted-squircle-light flex h-8 w-8 items-center justify-center rounded-full transition-all cursor-pointer ${
                                        isPinned ? 'text-primary ring-2 ring-primary/40' : 'text-gray-400 hover:text-primary'
                                    }`}
                                >
                                    <span className={`material-symbols-outlined text-[17px] ${isPinned ? 'fill-1' : ''}`}>push_pin</span>
                                </button>
                            </div>
                        </div>

                        {noteMode === 'memo' && (
                            <div className="liquid-spring-in">
                                <input
                                    type="datetime-local"
                                    value={remindAt}
                                    onChange={(e) => setRemindAt(e.target.value)}
                                    className="tactile-input w-full sm:w-auto rounded-2xl px-3.5 py-2 text-xs text-gray-900 dark:text-white"
                                />
                            </div>
                        )}

                        {/* Lightweight Borderless Title Input */}
                        <div className="w-full">
                            <label className="sr-only" htmlFor="note-title">{t('note.titlePlaceholder')}</label>
                            <input
                                ref={titleInputRef}
                                className="w-full bg-transparent border-b border-black/10 dark:border-white/15 px-1 py-2 text-xl md:text-2xl font-bold text-gray-900 placeholder-gray-400 dark:text-white dark:placeholder-gray-500 outline-none focus:border-primary transition-colors"
                                id="note-title"
                                placeholder={t('note.titlePlaceholder')}
                                type="text"
                                value={title}
                                onChange={(e) => setTitle(e.target.value)}
                            />
                        </div>

                        {/* Compact Single-Row Folder + Tags Strip */}
                        <div className="flex items-center gap-2 overflow-x-auto pb-0.5 scrollbar-hide">
                            <div className="shrink-0">
                                <SelectMenu
                                    compact
                                    ariaLabel={t('note.noFolder')}
                                    value={selectedFolderId}
                                    onChange={setSelectedFolderId}
                                    options={[
                                        { value: '', label: t('note.noFolder') },
                                        ...folders.map((folder) => ({ value: folder.id, label: folder.name })),
                                    ]}
                                    className="min-w-[128px]"
                                />
                            </div>
                            {tags.map(tag => (
                                <button
                                    type="button"
                                    key={tag.id}
                                    onClick={() => toggleTag(tag.id)}
                                    className={`shrink-0 px-3 py-1 rounded-full text-xs font-medium transition-all cursor-pointer active:scale-95 ${selectedTags.includes(tag.id)
                                        ? 'bg-primary text-white shadow-sm'
                                        : 'bg-black/[0.05] text-gray-600 hover:bg-black/[0.09] dark:bg-white/10 dark:text-gray-300 dark:hover:bg-white/15'
                                        }`}
                                >
                                    #{tag.name}
                                </button>
                            ))}
                            <div className="flex items-center gap-1 shrink-0">
                                <input
                                    className="bg-black/[0.04] dark:bg-white/10 border border-black/10 dark:border-white/15 rounded-full px-3 py-1 text-xs text-gray-700 dark:text-gray-200 placeholder-gray-400 focus:ring-2 focus:ring-primary outline-none w-24"
                                    placeholder={t('create.tagPlaceholder')}
                                    type="text"
                                    value={newTagName}
                                    onChange={(e) => setNewTagName(e.target.value)}
                                    onKeyDown={(e) => e.key === 'Enter' && handleAddTag()}
                                />
                                {newTagName && (
                                    <button type="button" onClick={handleAddTag} className="text-primary hover:text-primary/80 cursor-pointer" title={t('tags.createFirst')}>
                                        <span className="material-symbols-outlined text-[19px]">add_circle</span>
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Spacious Plain / Markdown Writing Area */}
                    <div className="p-4 md:p-6">
                        <textarea
                            ref={contentInputRef}
                            value={content}
                            onChange={(e) => setContent(e.target.value)}
                            placeholder={t('create.editorPlaceholder')}
                            rows={14}
                            className="w-full min-h-[320px] md:min-h-[420px] resize-y bg-transparent text-sm md:text-base leading-relaxed text-gray-800 dark:text-gray-100 placeholder-gray-400 outline-none border-none"
                        />
                    </div>
                </div>
            </div>
        </div>
    );
};

export default CreateNote;
