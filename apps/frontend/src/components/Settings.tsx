import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { STORAGE_MODE } from '../data/config';
import { getVault } from '../data/store';
import { SCHEMA_VERSION, type VaultStats } from '../data/vault';
import type { AIMemoryRow } from '../data/aiMemory';
import { localAIMemoryService } from '../services/local/aiMemoryService';
import {
    AGENT_TOOLS_CATALOG,
    AI_MODEL_PRESETS,
    AI_PERSONA_PRESETS,
    readAIConfig,
    writeAIConfig,
    type AIConfig,
    type AIProvider,
    type AIWritePolicy,
} from '../lib/aiConfig';
import { LiveOrb } from './ui/live-orb';
import {
    fetchAvailableModels,
    testModelAvailability,
    type ModelTestResult,
} from '../lib/aiModelClient';
import { useI18n } from '../i18n/I18nContext';
import LanguageSwitch from './LanguageSwitch';
import CollapsibleSection from './CollapsibleSection';
import { SelectMenu } from './ui/SelectMenu';

const Settings = () => {
    const { user } = useAuth();
    const { t, locale } = useI18n();
    const en = locale === 'en';
    const [stats, setStats] = useState<VaultStats | null>(null);
    const [aiCfg, setAiCfg] = useState<AIConfig>(() => readAIConfig());
    const [showKey, setShowKey] = useState(false);
    const [fetchedModels, setFetchedModels] = useState<string[]>([]);
    const [isFetchingModels, setIsFetchingModels] = useState(false);
    const [isTestingModel, setIsTestingModel] = useState(false);
    const [testResult, setTestResult] = useState<ModelTestResult | null>(null);
    const [memories, setMemories] = useState<AIMemoryRow[]>([]);
    const [newMemory, setNewMemory] = useState('');

    useEffect(() => {
        if (STORAGE_MODE !== 'local' || !user) return;
        let cancelled = false;
        void (async () => {
            try {
                const vault = await getVault();
                const [result, mems] = await Promise.all([
                    vault.stats(user.id),
                    localAIMemoryService.listMemories(),
                ]);
                if (!cancelled) {
                    setStats(result);
                    setMemories(mems);
                }
            } catch (error) {
                console.warn('[gonote] could not read local stats:', error);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [user]);

    const formatBytes = (bytes: number) => {
        if (bytes < 1024) return `${bytes} B`;
        if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
        return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    };

    const normalizedBaseUrl = aiCfg.baseUrl.trim().replace(/\/+$/, '');
    const currentPresetId =
        AI_MODEL_PRESETS.find(
            (p) => p.id !== 'custom' && p.baseUrl === normalizedBaseUrl && p.provider === aiCfg.provider,
        )?.id ?? 'custom';

    const handleModelPresetChange = (presetId: string) => {
        const preset = AI_MODEL_PRESETS.find((p) => p.id === presetId);
        if (!preset || preset.id === 'custom') return;
        const changedVendor =
            preset.baseUrl !== normalizedBaseUrl || preset.provider !== aiCfg.provider;
        const next: AIConfig = {
            ...aiCfg,
            provider: preset.provider,
            baseUrl: preset.baseUrl,
            model: changedVendor ? '' : aiCfg.model,
        };
        setAiCfg(next);
        setFetchedModels([]);
        setTestResult(null);
        writeAIConfig(next);
        toast.success(en ? `Switched API preset: ${preset.label}` : `已切换厂商预设：${preset.label}`);
    };

    const handleFetchModels = async () => {
        if (isFetchingModels) return;
        setIsFetchingModels(true);
        try {
            const models = await fetchAvailableModels(aiCfg);
            setFetchedModels(models);
            if (!aiCfg.model.trim() && models.length > 0) {
                const next = { ...aiCfg, model: models[0] };
                setAiCfg(next);
                writeAIConfig(next);
            }
            toast.success(en ? `Fetched ${models.length} models` : `已获取 ${models.length} 个可用模型`);
        } catch (err) {
            toast.error(err instanceof Error ? err.message : en ? 'Failed to fetch models' : '获取模型列表失败');
        } finally {
            setIsFetchingModels(false);
        }
    };

    const handleTestModel = async () => {
        if (isTestingModel) return;
        setIsTestingModel(true);
        setTestResult(null);
        try {
            const result = await testModelAvailability(aiCfg);
            setTestResult(result);
            if (result.ok) {
                toast.success(
                    en
                        ? `Model is ready (${result.latencyMs}ms)`
                        : `模型可用（耗时 ${result.latencyMs}ms）`,
                );
            } else {
                toast.error(result.error || (en ? 'Model check failed' : '模型检测失败'));
            }
        } finally {
            setIsTestingModel(false);
        }
    };

    const handleSaveAI = () => {
        writeAIConfig(aiCfg);
        toast.success(en ? 'AI configuration saved' : 'AI 模型与角色配置已保存');
    };

    const handleToggleTool = (toolId: string) => {
        const current = aiCfg.disabledTools ?? [];
        const isDisabled = current.includes(toolId);
        const nextDisabled = isDisabled
            ? current.filter((id) => id !== toolId)
            : [...current, toolId];
        const next: AIConfig = { ...aiCfg, disabledTools: nextDisabled };
        setAiCfg(next);
        writeAIConfig(next);
    };

    const handleAddMemory = async () => {
        const trimmed = newMemory.trim();
        if (!trimmed) return;
        try {
            const added = await localAIMemoryService.addMemory(trimmed, 'habit');
            setMemories((prev) => [added, ...prev]);
            setNewMemory('');
            toast.success('已添加长期记忆');
        } catch (err) {
            toast.error(err instanceof Error ? err.message : '添加失败');
        }
    };

    const handleDeleteMemory = async (id: string) => {
        try {
            await localAIMemoryService.deleteMemory(id);
            setMemories((prev) => prev.filter((m) => m.id !== id));
        } catch {
            toast.error('删除失败');
        }
    };

    const currentPersonaName =
        AI_PERSONA_PRESETS.find((p) => p.id === aiCfg.personaId)?.name ?? '默认风格';

    return (
        <div className="flex-1 overflow-y-auto p-4 md:p-8">
            <div className="mx-auto flex max-w-4xl flex-col gap-4 pb-12">
                <div className="flex flex-col gap-1 pb-1">
                    <h2 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-white">
                        {t('settings.title')}
                    </h2>
                    <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400">
                        {en ? 'Local open-source preferences · tap any section to expand' : '本地开源应用设置 · 点击下方栏目展开或收起'}
                    </p>
                </div>

                {/* Language preference */}
                <section className="rounded-2xl border border-border-light bg-card-light dark:bg-card-dark dark:border-border-dark shadow-sm">
                    <div className="flex flex-col gap-3 p-4 md:px-5 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                            <h3 className="text-sm md:text-base font-semibold text-gray-900 dark:text-white">
                                {t('settings.language')}
                            </h3>
                            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                {t('settings.languageHint')}
                            </p>
                        </div>
                        <LanguageSwitch />
                    </div>
                </section>

                {/* Collapsible: AI Configuration */}
                <CollapsibleSection
                    title={en ? 'AI Assistant Settings' : 'AI 助手配置'}
                    subtitle={en ? 'Model presets, protocol, API Key & persona style' : '模型预设、协议格式、API Key 与角色回答风格'}
                    badge={`${aiCfg.model || (en ? 'Unset' : '未配置')} · ${currentPersonaName}`}
                    iconSlot={
                        <LiveOrb
                            variant="webgl"
                            colors={['#9B7BFF', '#67E8F9', '#FCD34D']}
                            size={32}
                            interactive={false}
                            blink={true}
                        />
                    }
                    defaultOpen={true}
                >
                    <div className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <div className="block text-xs font-medium text-gray-500 mb-1">
                                    {en ? 'Vendor API Preset (Auto-saved)' : '常用厂商 API 预设（自动保存）'}
                                </div>
                                <SelectMenu
                                    ariaLabel={en ? 'Vendor API Preset' : '常用厂商 API 预设'}
                                    value={currentPresetId}
                                    onChange={handleModelPresetChange}
                                    options={AI_MODEL_PRESETS.map((p) => ({
                                        value: p.id,
                                        label: p.label,
                                    }))}
                                />
                            </div>

                            <div>
                                <div className="block text-xs font-medium text-gray-500 mb-1">
                                    兼容消息协议
                                </div>
                                <SelectMenu
                                    ariaLabel="兼容消息协议"
                                    value={aiCfg.provider}
                                    onChange={(val) => setAiCfg({ ...aiCfg, provider: val as AIProvider })}
                                    options={[
                                        { value: 'openai', label: 'OpenAI 兼容格式' },
                                        { value: 'anthropic', label: 'Anthropic (Claude) 格式' },
                                    ]}
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <label className="block text-xs font-medium text-gray-500 mb-1" htmlFor="ai-apikey">
                                    API Key
                                </label>
                                <div className="relative">
                                    <input
                                        id="ai-apikey"
                                        type={showKey ? 'text' : 'password'}
                                        value={aiCfg.apiKey}
                                        onChange={(e) => setAiCfg({ ...aiCfg, apiKey: e.target.value })}
                                        placeholder="sk-..."
                                        className="w-full rounded-xl border border-purple-200/70 dark:border-white/15 bg-purple-50/50 dark:bg-[#241E4E]/85 px-3 py-2.5 pr-12 text-sm text-gray-900 dark:text-white"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowKey((v) => !v)}
                                        className="absolute inset-y-0 right-0 px-3 text-xs text-gray-400 hover:text-gray-600 cursor-pointer"
                                    >
                                        {showKey ? '隐藏' : '显示'}
                                    </button>
                                </div>
                            </div>

                            <div>
                                <div className="flex items-center justify-between mb-1">
                                    <label className="block text-xs font-medium text-gray-500" htmlFor="ai-model">
                                        {en ? 'Model Name' : '模型名称（Model）'}
                                    </label>
                                    {fetchedModels.length > 0 && (
                                        <span className="text-[11px] text-primary font-medium">
                                            {en ? `${fetchedModels.length} models` : `已获取 ${fetchedModels.length} 个模型`}
                                        </span>
                                    )}
                                </div>
                                <div className="flex gap-2">
                                    <input
                                        id="ai-model"
                                        type="text"
                                        value={aiCfg.model}
                                        onChange={(e) => {
                                            setAiCfg({ ...aiCfg, model: e.target.value });
                                            setTestResult(null);
                                        }}
                                        placeholder={en ? 'e.g. deepseek-flash' : '输入或获取模型（如 deepseek-flash）'}
                                        className="min-w-0 flex-1 rounded-xl border border-purple-200/70 dark:border-white/15 bg-purple-50/50 dark:bg-[#241E4E]/85 px-3 py-2.5 text-sm text-gray-900 dark:text-white"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => void handleFetchModels()}
                                        disabled={isFetchingModels}
                                        className="shrink-0 rounded-xl border border-primary/40 bg-primary/10 px-3 py-2 text-xs font-semibold text-primary hover:bg-primary/20 disabled:opacity-50 cursor-pointer"
                                    >
                                        {isFetchingModels
                                            ? en
                                                ? 'Fetching...'
                                                : '获取中...'
                                            : en
                                              ? 'Fetch Models'
                                              : '获取模型列表'}
                                    </button>
                                </div>
                                {fetchedModels.length > 0 && (
                                    <div className="mt-2">
                                        <SelectMenu
                                            ariaLabel={en ? 'Select fetched model' : '选择已获取的模型'}
                                            value={fetchedModels.includes(aiCfg.model) ? aiCfg.model : ''}
                                            onChange={(val) => {
                                                const next = { ...aiCfg, model: val };
                                                setAiCfg(next);
                                                setTestResult(null);
                                                writeAIConfig(next);
                                            }}
                                            placeholder={en ? 'Pick a model from list...' : '从已获取列表中选择模型...'}
                                            options={fetchedModels.map((m) => ({
                                                value: m,
                                                label: m,
                                            }))}
                                        />
                                    </div>
                                )}
                            </div>
                        </div>

                        <div>
                            <label className="block text-xs font-medium text-gray-500 mb-1" htmlFor="ai-baseurl">
                                模型 API Base URL
                            </label>
                            <input
                                id="ai-baseurl"
                                type="url"
                                value={aiCfg.baseUrl}
                                onChange={(e) => setAiCfg({ ...aiCfg, baseUrl: e.target.value })}
                                placeholder="https://api.deepseek.com/v1"
                                className="w-full rounded-xl border border-border-light dark:border-white/15 bg-gray-50 dark:bg-[#241E4E]/90 px-3 py-2.5 text-sm text-gray-900 dark:text-white"
                            />
                        </div>

                        {/* Persona Dropdown + Custom Input */}
                        <div className="space-y-2.5 pt-2 border-t border-border-light dark:border-border-dark">
                            <div className="block text-xs font-medium text-gray-500">
                                AI 角色与回答风格
                            </div>
                            <SelectMenu
                                ariaLabel="AI 角色与回答风格"
                                value={aiCfg.personaId}
                                onChange={(val) => {
                                    const next = { ...aiCfg, personaId: val };
                                    setAiCfg(next);
                                    writeAIConfig(next);
                                }}
                                options={AI_PERSONA_PRESETS.map((p) => ({
                                    value: p.id,
                                    label: p.name,
                                    description: p.description,
                                }))}
                            />

                            {aiCfg.personaId === 'custom' && (
                                <textarea
                                    rows={3}
                                    value={aiCfg.customPersonaPrompt}
                                    onChange={(e) => setAiCfg({ ...aiCfg, customPersonaPrompt: e.target.value })}
                                    placeholder="输入你希望 AI 扮演的角色与说话风格..."
                                    className="w-full rounded-xl border border-purple-200/70 dark:border-white/15 bg-purple-50/50 dark:bg-[#241E4E]/85 px-3 py-2.5 text-sm text-gray-900 dark:text-white"
                                />
                            )}
                        </div>

                            <div className="pt-2 border-t border-border-light dark:border-border-dark space-y-1.5">
                                <div className="block text-xs font-medium text-gray-500">
                                    {en ? 'AI Data Modification Permission' : 'AI 数据修改权限（记账与笔记写入）'}
                                </div>
                                <SelectMenu
                                    ariaLabel={en ? 'AI Data Modification Permission' : 'AI 数据修改权限'}
                                    value={aiCfg.writePolicy}
                                    onChange={(val) => {
                                        const next = { ...aiCfg, writePolicy: val as AIWritePolicy };
                                        setAiCfg(next);
                                        writeAIConfig(next);
                                    }}
                                    options={[
                                        {
                                            value: 'confirm',
                                            label: en ? 'Manual Confirm (Recommended)' : '手动确认（推荐）',
                                            description: en ? 'Ask before writing bills or notes' : 'AI 拟定操作后由你点击确认才生效',
                                        },
                                        {
                                            value: 'readonly',
                                            label: en ? 'Read-Only (Strict Limit)' : '完全限制（只读模式）',
                                            description: en ? 'AI can only query & analyze' : '禁用所有写入工具，仅允许查询与分析',
                                        },
                                        {
                                            value: 'auto',
                                            label: en ? 'Auto Execute' : '自动执行',
                                            description: en ? 'Automatically save AI edits' : '对话触发记账或笔记润色后直接写入本地',
                                        },
                                    ]}
                                />
                            </div>

                            <div className="flex flex-col sm:flex-row gap-3 pt-1">
                            <label className="flex items-center gap-2 text-xs sm:text-sm text-gray-700 dark:text-gray-300 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={aiCfg.includeBills}
                                    onChange={(e) => setAiCfg({ ...aiCfg, includeBills: e.target.checked })}
                                    className="rounded border-gray-300 text-primary"
                                />
                                <span>允许 AI 工具检索本地账单</span>
                            </label>
                            <label className="flex items-center gap-2 text-xs sm:text-sm text-gray-700 dark:text-gray-300 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={aiCfg.includeNotes}
                                    onChange={(e) => setAiCfg({ ...aiCfg, includeNotes: e.target.checked })}
                                    className="rounded border-gray-300 text-primary"
                                />
                                <span>允许 AI 工具检索私密笔记</span>
                            </label>
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                            <button
                                type="button"
                                onClick={() => void handleTestModel()}
                                disabled={isTestingModel}
                                className="rounded-xl border border-purple-200/70 dark:border-white/15 bg-purple-50/80 dark:bg-[#241E4E]/90 px-4 py-2 text-xs sm:text-sm font-semibold text-gray-800 dark:text-gray-100 hover:bg-purple-100/80 dark:hover:bg-[#2d2660] disabled:opacity-50 cursor-pointer"
                            >
                                {isTestingModel
                                    ? en
                                        ? 'Testing...'
                                        : '检测中...'
                                    : en
                                      ? 'Test Model'
                                      : '检测模型是否可用'}
                            </button>
                            <button
                                type="button"
                                onClick={handleSaveAI}
                                className="rounded-xl bg-primary px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-primary/90 cursor-pointer"
                            >
                                {en ? 'Save Config' : '保存配置'}
                            </button>
                        </div>

                        {testResult && (
                            <div
                                className={`rounded-xl px-3.5 py-2.5 text-xs border ${
                                    testResult.ok
                                        ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-700/50 text-emerald-700 dark:text-emerald-300'
                                        : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-700/50 text-rose-700 dark:text-rose-300'
                                }`}
                            >
                                {testResult.ok ? (
                                    <span>
                                        {en
                                            ? `Model available · ${testResult.latencyMs}ms`
                                            : `模型连接可用 · 耗时 ${testResult.latencyMs}ms`}
                                        {testResult.replyPreview ? ` · “${testResult.replyPreview}”` : ''}
                                    </span>
                                ) : (
                                    <span>
                                        {en ? 'Check failed: ' : '检测失败：'}
                                        {testResult.error}
                                    </span>
                                )}
                            </div>
                        )}
                    </div>
                </CollapsibleSection>

                {/* Collapsible: Agent Tools Catalog & Toggles */}
                <CollapsibleSection
                    title={en ? 'Agent Tools & Capabilities' : 'Agent 内置工具与开关'}
                    subtitle={
                        en
                            ? 'See what the AI Agent can do and toggle individual tools'
                            : '直观查看 Agent 可执行的操作，支持逐项开启或禁用'
                    }
                    badge={`${AGENT_TOOLS_CATALOG.length - (aiCfg.disabledTools?.length ?? 0)}/${AGENT_TOOLS_CATALOG.length}`}
                    icon="build"
                    defaultOpen={false}
                >
                    <div className="space-y-2.5">
                        {aiCfg.writePolicy === 'readonly' && (
                            <div className="rounded-xl border border-amber-300/60 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-600/40 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
                                {en
                                    ? 'Read-only mode is active: all write tools are automatically disabled during chat.'
                                    : '当前处于「完全限制（只读模式）」，对话时所有写入类工具都会自动禁用。'}
                            </div>
                        )}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {AGENT_TOOLS_CATALOG.map((tool) => {
                                const disabledBySwitch = (aiCfg.disabledTools ?? []).includes(tool.id);
                                const blockedByPolicy =
                                    tool.category === 'write' && aiCfg.writePolicy === 'readonly';
                                const enabled = !disabledBySwitch && !blockedByPolicy;
                                return (
                                    <div
                                        key={tool.id}
                                        className={`flex items-start justify-between gap-3 rounded-xl border px-3.5 py-3 transition-colors ${
                                            enabled
                                                ? 'border-border-light dark:border-white/10 bg-gray-50/70 dark:bg-[#241E4E]/50'
                                                : 'border-border-light/60 dark:border-white/5 bg-gray-100/50 dark:bg-black/20 opacity-65'
                                        }`}
                                    >
                                        <div className="flex items-start gap-2.5 min-w-0">
                                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary mt-0.5">
                                                <span className="material-symbols-outlined text-[18px]">
                                                    {tool.icon}
                                                </span>
                                            </div>
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                    <span className="text-xs sm:text-sm font-semibold text-gray-900 dark:text-white">
                                                        {en ? tool.enName : tool.name}
                                                    </span>
                                                    <span
                                                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
                                                            tool.category === 'write'
                                                                ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                                                                : 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                                                        }`}
                                                    >
                                                        {tool.category === 'write'
                                                            ? en
                                                                ? 'Write'
                                                                : '写入'
                                                            : en
                                                              ? 'Read'
                                                              : '查询'}
                                                    </span>
                                                </div>
                                                <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5 leading-relaxed">
                                                    {en ? tool.enDescription : tool.description}
                                                </p>
                                            </div>
                                        </div>

                                        <button
                                            type="button"
                                            role="switch"
                                            aria-checked={!disabledBySwitch}
                                            disabled={blockedByPolicy}
                                            onClick={() => handleToggleTool(tool.id)}
                                            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:cursor-not-allowed mt-1 ${
                                                !disabledBySwitch && !blockedByPolicy
                                                    ? 'bg-primary'
                                                    : 'bg-gray-300 dark:bg-white/20'
                                            }`}
                                        >
                                            <span
                                                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                                                    !disabledBySwitch && !blockedByPolicy
                                                        ? 'translate-x-4.5'
                                                        : 'translate-x-1'
                                                }`}
                                            />
                                        </button>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </CollapsibleSection>

                {/* Collapsible: Long-term AI Memory */}
                <CollapsibleSection
                    title={en ? 'AI Long-Term Memory' : 'AI 长期记忆'}
                    subtitle={en ? 'Manage budget goals and spending habits' : '管理长期预算目标与消费偏好'}
                    badge={en ? `${memories.length} items` : `${memories.length} 条`}
                    icon="psychology"
                    defaultOpen={false}
                >
                    <div className="space-y-3">
                        <div className="flex gap-2">
                            <input
                                type="text"
                                value={newMemory}
                                onChange={(e) => setNewMemory(e.target.value)}
                                placeholder="例如：每月餐饮预算不超过 2000 元"
                                className="flex-1 rounded-xl border border-border-light dark:border-border-dark bg-gray-50 dark:bg-[#24253a] px-3 py-2 text-sm text-gray-900 dark:text-white"
                            />
                            <button
                                type="button"
                                onClick={() => void handleAddMemory()}
                                className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary/90 cursor-pointer"
                            >
                                添加
                            </button>
                        </div>
                        {memories.length === 0 ? (
                            <p className="text-xs text-gray-400">暂无长期记忆条目。</p>
                        ) : (
                            <ul className="space-y-2">
                                {memories.map((m) => (
                                    <li
                                        key={m.id}
                                        className="flex items-center justify-between gap-3 rounded-xl bg-gray-50 dark:bg-[#24253a] px-3.5 py-2 text-sm"
                                    >
                                        <span className="text-gray-800 dark:text-gray-200">{m.content}</span>
                                        <button
                                            type="button"
                                            onClick={() => void handleDeleteMemory(m.id)}
                                            className="text-xs text-gray-400 hover:text-rose-500 shrink-0 cursor-pointer"
                                        >
                                            删除
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </CollapsibleSection>

                {/* Collapsible: Agent Tools Catalog & Toggles */}
                <CollapsibleSection
                    title={en ? 'Agent Tools & Capabilities' : 'Agent 内置工具与开关'}
                    subtitle={
                        en
                            ? 'See what the AI Agent can do and toggle individual tools'
                            : '直观查看 Agent 可执行的操作，支持逐项开启或禁用'
                    }
                    badge={`${AGENT_TOOLS_CATALOG.length - (aiCfg.disabledTools?.length ?? 0)}/${AGENT_TOOLS_CATALOG.length}`}
                    icon="build"
                    defaultOpen={false}
                >
                    <div className="space-y-2.5">
                        {aiCfg.writePolicy === 'readonly' && (
                            <div className="rounded-xl border border-amber-300/60 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-600/40 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
                                {en
                                    ? 'Read-only mode is active: all write tools are automatically disabled during chat.'
                                    : '当前处于「完全限制（只读模式）」，对话时所有写入类工具都会自动禁用。'}
                            </div>
                        )}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {AGENT_TOOLS_CATALOG.map((tool) => {
                                const disabledBySwitch = (aiCfg.disabledTools ?? []).includes(tool.id);
                                const blockedByPolicy =
                                    tool.category === 'write' && aiCfg.writePolicy === 'readonly';
                                const enabled = !disabledBySwitch && !blockedByPolicy;
                                return (
                                    <div
                                        key={tool.id}
                                        className={`flex items-start justify-between gap-3 rounded-xl border px-3.5 py-3 transition-colors ${
                                            enabled
                                                ? 'border-border-light dark:border-white/10 bg-gray-50/70 dark:bg-[#241E4E]/50'
                                                : 'border-border-light/60 dark:border-white/5 bg-gray-100/50 dark:bg-black/20 opacity-65'
                                        }`}
                                    >
                                        <div className="flex items-start gap-2.5 min-w-0">
                                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary mt-0.5">
                                                <span className="material-symbols-outlined text-[18px]">
                                                    {tool.icon}
                                                </span>
                                            </div>
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                    <span className="text-xs sm:text-sm font-semibold text-gray-900 dark:text-white">
                                                        {en ? tool.enName : tool.name}
                                                    </span>
                                                    <span
                                                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
                                                            tool.category === 'write'
                                                                ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                                                                : 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                                                        }`}
                                                    >
                                                        {tool.category === 'write'
                                                            ? en
                                                                ? 'Write'
                                                                : '写入'
                                                            : en
                                                              ? 'Read'
                                                              : '查询'}
                                                    </span>
                                                </div>
                                                <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5 leading-relaxed">
                                                    {en ? tool.enDescription : tool.description}
                                                </p>
                                            </div>
                                        </div>

                                        <button
                                            type="button"
                                            role="switch"
                                            aria-checked={!disabledBySwitch}
                                            disabled={blockedByPolicy}
                                            onClick={() => handleToggleTool(tool.id)}
                                            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:cursor-not-allowed mt-1 ${
                                                !disabledBySwitch && !blockedByPolicy
                                                    ? 'bg-primary'
                                                    : 'bg-gray-300 dark:bg-white/20'
                                            }`}
                                        >
                                            <span
                                                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                                                    !disabledBySwitch && !blockedByPolicy
                                                        ? 'translate-x-4.5'
                                                        : 'translate-x-1'
                                                }`}
                                            />
                                        </button>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </CollapsibleSection>

                {/* Collapsible: Local Storage Stats */}
                {STORAGE_MODE === 'local' && (
                    <CollapsibleSection
                        title={t('settings.localStorage')}
                        subtitle={en ? 'On-device SQLite storage summary' : '本机 SQLite 数据库存储统计'}
                        badge={stats ? `${stats.notes} ${t('common.notes')}` : undefined}
                        icon="database"
                        defaultOpen={false}
                    >
                        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                            {[
                                { label: t('common.notes'), value: stats ? String(stats.notes) : '-' },
                                { label: t('common.folders'), value: stats ? String(stats.folders) : '-' },
                                { label: t('common.tags'), value: stats ? String(stats.tags) : '-' },
                                {
                                    label: t('common.attachments'),
                                    value: stats ? `${stats.attachments} · ${formatBytes(stats.attachmentBytes)}` : '-',
                                },
                            ].map((item) => (
                                <div key={item.label} className="rounded-xl bg-gray-50 dark:bg-[#24253a] px-3 py-2.5">
                                    <dt className="text-xs text-gray-500 dark:text-gray-400">{item.label}</dt>
                                    <dd className="mt-0.5 text-sm font-semibold text-gray-900 dark:text-white">
                                        {item.value}
                                    </dd>
                                </div>
                            ))}
                        </dl>
                        {stats && (
                            <p className="mt-3 text-xs text-gray-400 dark:text-gray-500">
                                {t('settings.engine', { driver: stats.driver, schema: SCHEMA_VERSION })}
                            </p>
                        )}
                    </CollapsibleSection>
                )}
            </div>
        </div>
    );
};

export default Settings;
