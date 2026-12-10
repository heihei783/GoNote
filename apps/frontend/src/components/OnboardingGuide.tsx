import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  AI_MODEL_PRESETS,
  readAIConfig,
  writeAIConfig,
} from '../lib/aiConfig';
import { LiveOrb } from './ui/live-orb';
import { SelectMenu } from './ui/SelectMenu';

const ONBOARDING_KEY = 'gonote.onboarding.completed';

const OnboardingGuide = () => {
  const navigate = useNavigate();
  const [visible, setVisible] = useState(() => {
    try {
      return localStorage.getItem(ONBOARDING_KEY) !== '1';
    } catch {
      return false;
    }
  });
  const [step, setStep] = useState(0);
  const [cfg, setCfg] = useState(() => readAIConfig());

  if (!visible) return null;

  const markDone = (goSettings = false) => {
    try {
      localStorage.setItem(ONBOARDING_KEY, '1');
    } catch {
      // ignore
    }
    setVisible(false);
    if (goSettings) {
      navigate('/settings');
    }
  };

  const normalizedBaseUrl = cfg.baseUrl.trim().replace(/\/+$/, '');
  const currentPresetId =
    AI_MODEL_PRESETS.find(
      (p) => p.id !== 'custom' && p.baseUrl === normalizedBaseUrl && p.provider === cfg.provider,
    )?.id ?? 'custom';

  const handleSaveStep2 = () => {
    writeAIConfig(cfg);
    toast.success('AI 配置已保存');
    setStep(2);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-3xl border border-primary/30 bg-card-light dark:bg-[#19143B] p-6 shadow-2xl space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <LiveOrb
              variant="webgl"
              colors={['#9B7BFF', '#67E8F9', '#FCD34D']}
              size={38}
              interactive={false}
              blink={true}
            />
            <div>
              <h2 className="text-base font-bold text-gray-900 dark:text-white">
                {step === 0
                  ? '欢迎使用 GoNote'
                  : step === 1
                    ? '快速配置 AI 助手'
                    : '上手小贴士'}
              </h2>
              <p className="text-[11px] text-gray-500 dark:text-gray-400">
                初次使用指引 · 第 {step + 1} / 3 步（完成后不再弹出）
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => markDone(false)}
            className="text-xs text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer"
          >
            跳过
          </button>
        </div>

        {step === 0 && (
          <div className="space-y-3 text-xs sm:text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
            <div className="rounded-2xl border border-purple-200/60 dark:border-white/10 bg-purple-50/60 dark:bg-[#241E4E]/60 p-3.5 space-y-1.5">
              <p className="flex items-center gap-1.5 font-semibold text-gray-900 dark:text-white">
                <span className="material-symbols-outlined text-[17px] text-primary">verified_user</span>
                <span>本地优先 · 隐私安全</span>
              </p>
              <p>
                你的所有账单、分类、账户和私密笔记都保存在本机 SQLite 数据库中，无需注册登录即可离线使用。
              </p>
            </div>
            <div className="rounded-2xl border border-purple-200/60 dark:border-white/10 bg-purple-50/60 dark:bg-[#241E4E]/60 p-3.5 space-y-1.5">
              <p className="flex items-center gap-1.5 font-semibold text-gray-900 dark:text-white">
                <span className="material-symbols-outlined text-[17px] text-primary">upload_file</span>
                <span>支持一键导入导出</span>
              </p>
              <p>
                在记账页可直接导入微信/支付宝的 <code className="text-primary">.xlsx</code> /{' '}
                <code className="text-primary">.csv</code> 账单，也支持从其他 App「用 GoNote 打开」导入。
              </p>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-3">
            <p className="text-xs text-gray-500 dark:text-gray-400">
              填入你常用的大模型 API Key 后即可开启端侧直连对话、自然语言记账与小票识图记账（也可跳过稍后在「设置」中配置）：
            </p>
            <div>
              <div className="text-xs font-medium text-gray-500 mb-1">厂商 API 预设</div>
              <SelectMenu
                ariaLabel="厂商 API 预设"
                value={currentPresetId}
                onChange={(id) => {
                  const preset = AI_MODEL_PRESETS.find((p) => p.id === id);
                  if (!preset || preset.id === 'custom') return;
                  setCfg({ ...cfg, provider: preset.provider, baseUrl: preset.baseUrl });
                }}
                options={AI_MODEL_PRESETS.map((p) => ({ value: p.id, label: p.label }))}
              />
            </div>
            <div>
              <div className="text-xs font-medium text-gray-500 mb-1">API Key</div>
              <input
                type="password"
                value={cfg.apiKey}
                onChange={(e) => setCfg({ ...cfg, apiKey: e.target.value })}
                placeholder="sk-..."
                className="w-full rounded-xl border border-border-light dark:border-white/15 bg-gray-50 dark:bg-[#241E4E] px-3 py-2 text-sm text-gray-900 dark:text-white"
              />
            </div>
            <div>
              <div className="text-xs font-medium text-gray-500 mb-1">模型名称（Model）</div>
              <input
                type="text"
                value={cfg.model}
                onChange={(e) => setCfg({ ...cfg, model: e.target.value })}
                placeholder="例如 deepseek-flash / gpt-6.1-sol / gemini-3.8-flash"
                className="w-full rounded-xl border border-border-light dark:border-white/15 bg-gray-50 dark:bg-[#241E4E] px-3 py-2 text-sm text-gray-900 dark:text-white"
              />
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-2.5 text-xs sm:text-sm text-gray-600 dark:text-gray-300">
            <div className="rounded-2xl border border-purple-200/60 dark:border-white/10 bg-purple-50/60 dark:bg-[#241E4E]/60 p-3 flex items-start gap-2">
              <span className="material-symbols-outlined text-[18px] text-primary mt-0.5">auto_awesome</span>
              <div>
                <span className="font-semibold text-primary">星灵悬浮球：</span>
                点击可随时进入 AI 助手，长按可自由拖动位置。
              </div>
            </div>
            <div className="rounded-2xl border border-purple-200/60 dark:border-white/10 bg-purple-50/60 dark:bg-[#241E4E]/60 p-3 flex items-start gap-2">
              <span className="material-symbols-outlined text-[18px] text-primary mt-0.5">photo_camera</span>
              <div>
                <span className="font-semibold text-primary">识图自动记账：</span>
                使用支持视觉的模型时，在聊天栏点击相册按钮上传小票或账单截图即可自动记账。
              </div>
            </div>
            <div className="rounded-2xl border border-purple-200/60 dark:border-white/10 bg-purple-50/60 dark:bg-[#241E4E]/60 p-3 flex items-start gap-2">
              <span className="material-symbols-outlined text-[18px] text-primary mt-0.5">build</span>
              <div>
                <span className="font-semibold text-primary">工具开关与权限：</span>
                可在「设置」中查看 Agent 支持的所有工具，并自定义开启或禁用。
              </div>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between pt-2">
          <div className="flex gap-1.5">
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className={`h-2 rounded-full transition-all ${
                  step === i ? 'w-6 bg-primary' : 'w-2 bg-gray-300 dark:bg-white/20'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {step > 0 && (
              <button
                type="button"
                onClick={() => setStep((s) => s - 1)}
                className="rounded-xl border border-border-light dark:border-white/15 px-3.5 py-2 text-xs font-medium text-gray-600 dark:text-gray-300 cursor-pointer"
              >
                上一步
              </button>
            )}
            {step === 0 && (
              <button
                type="button"
                onClick={() => setStep(1)}
                className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary/90 cursor-pointer"
              >
                下一步：配置 AI
              </button>
            )}
            {step === 1 && (
              <button
                type="button"
                onClick={handleSaveStep2}
                className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary/90 cursor-pointer"
              >
                保存并继续
              </button>
            )}
            {step === 2 && (
              <>
                <button
                  type="button"
                  onClick={() => markDone(true)}
                  className="rounded-xl border border-primary/40 px-3.5 py-2 text-xs font-semibold text-primary hover:bg-primary/10 cursor-pointer"
                >
                  去设置详情
                </button>
                <button
                  type="button"
                  onClick={() => markDone(false)}
                  className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary/90 cursor-pointer"
                >
                  开始使用
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default OnboardingGuide;
