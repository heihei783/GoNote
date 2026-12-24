import React, { useState } from 'react';
import { getAppLockConfig, verifyAppPin } from '../../lib/appLock';
import { hapticLight, hapticSuccess, hapticWarning } from '../../lib/haptics';

interface AppLockScreenProps {
  onUnlock: () => void;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'back'];

export const AppLockScreen: React.FC<AppLockScreenProps> = ({ onUnlock }) => {
  const cfg = getAppLockConfig();
  const targetLen = cfg?.pinLength ?? 4;
  const [digits, setDigits] = useState('');
  const [errorText, setErrorText] = useState('');
  const [shaking, setShaking] = useState(false);

  const handleDigit = async (key: string) => {
    if (!key) return;
    hapticLight();
    setErrorText('');

    if (key === 'back') {
      setDigits((prev) => prev.slice(0, -1));
      return;
    }

    const next = (digits + key).slice(0, targetLen);
    setDigits(next);

    if (next.length === targetLen) {
      const ok = await verifyAppPin(next);
      if (ok) {
        hapticSuccess();
        onUnlock();
      } else {
        hapticWarning();
        setShaking(true);
        setErrorText('密码错误，请重试');
        setTimeout(() => {
          setShaking(false);
          setDigits('');
        }, 420);
      }
    }
  };

  return (
    <div className="fixed inset-0 z-[9999] flex flex-col items-center justify-center p-6 anime-starry-bg">
      <div
        className={`liquid-glass-panel liquid-spring-in w-full max-w-xs rounded-[32px] p-6 text-center transition-transform ${
          shaking ? 'translate-x-2' : ''
        }`}
      >
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-indigo-600 text-white shadow-lg">
          <span className="material-symbols-outlined text-[28px]">lock</span>
        </div>
        <h2 className="text-lg font-bold text-gray-900 dark:text-white">GoNote 隐私保护</h2>
        <p className="mt-1 text-xs text-gray-500 dark:text-gray-300">请输入 {targetLen} 位数字解锁密码</p>

        {/* PIN Dots */}
        <div className="my-5 flex items-center justify-center gap-3.5">
          {Array.from({ length: targetLen }).map((_, idx) => (
            <span
              key={idx}
              className={`h-3.5 w-3.5 rounded-full transition-all duration-200 ${
                idx < digits.length
                  ? 'scale-110 bg-primary shadow-[0_0_12px_rgba(139,123,255,0.75)]'
                  : 'border-2 border-gray-300 dark:border-white/25 bg-transparent'
              }`}
            />
          ))}
        </div>

        {errorText ? (
          <p className="mb-3 text-xs font-medium text-rose-500">{errorText}</p>
        ) : (
          <div className="mb-3 h-4" />
        )}

        {/* Tactile Keypad */}
        <div className="grid grid-cols-3 gap-2.5">
          {KEYS.map((key, idx) => {
            if (!key) return <div key={`empty-${idx}`} />;
            return (
              <button
                key={key}
                type="button"
                onClick={() => void handleDigit(key)}
                className="tactile-btn flex h-14 items-center justify-center rounded-2xl text-lg font-bold text-gray-900 dark:text-white cursor-pointer"
              >
                {key === 'back' ? (
                  <span className="material-symbols-outlined text-[22px]">backspace</span>
                ) : (
                  key
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
