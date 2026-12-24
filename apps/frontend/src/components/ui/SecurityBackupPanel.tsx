import React, { useRef, useState } from 'react';
import toast from 'react-hot-toast';
import {
  clearAppPinLock,
  getAppLockConfig,
  setAppPinLock,
} from '../../lib/appLock';
import { exportFullBackup, restoreFullBackup } from '../../lib/backup';
import { triggerBrowserDownload } from '../../lib/export';
import { hapticLight, hapticSuccess } from '../../lib/haptics';
import CollapsibleSection from '../CollapsibleSection';

export const SecurityBackupPanel: React.FC = () => {
  const [lockEnabled, setLockEnabled] = useState(() => getAppLockConfig() !== null);
  const [pinInput, setPinInput] = useState('');
  const [backupPassword, setBackupPassword] = useState('');
  const [restorePassword, setRestorePassword] = useState('');
  const [exporting, setExporting] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSetPin = async () => {
    try {
      await setAppPinLock(pinInput);
      setLockEnabled(true);
      setPinInput('');
      hapticSuccess();
      toast.success('隐私 PIN 锁已启用，下次启动生效');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '设置密码失败');
    }
  };

  const handleClearPin = () => {
    clearAppPinLock();
    setLockEnabled(false);
    hapticLight();
    toast.success('已关闭启动隐私锁');
  };

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const content = await exportFullBackup(backupPassword);
      const stamp = new Date().toISOString().slice(0, 10);
      triggerBrowserDownload(
        `GoNote-backup-${stamp}.gonote`,
        content,
        'application/json;charset=utf-8;',
      );
      hapticSuccess();
      toast.success(backupPassword.trim() ? '已导出 AES-256 加密备份包' : '已导出全量 .gonote 备份包');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '导出备份失败');
    } finally {
      setExporting(false);
    }
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || restoring) return;
    setRestoring(true);
    try {
      const raw = await file.text();
      const res = await restoreFullBackup(raw, restorePassword);
      hapticSuccess();
      toast.success(
        `恢复完成：笔记 +${res.notesRestored}、账单 +${res.transactionsRestored}、文件夹 +${res.foldersRestored}`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '恢复备份失败');
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Privacy PIN Lock */}
      <CollapsibleSection
        title="本地隐私安全锁"
        subtitle={lockEnabled ? '已开启启动数字密码保护' : '为账单和私密笔记设置 4~6 位启动 PIN 码'}
        icon="lock"
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between rounded-2xl bg-black/[0.03] dark:bg-white/[0.05] px-3.5 py-2.5 text-xs">
            <span className="font-medium text-gray-800 dark:text-gray-100">
              当前状态：{lockEnabled ? '已开启保护' : '未开启'}
            </span>
            {lockEnabled && (
              <button
                type="button"
                onClick={handleClearPin}
                className="rounded-full bg-rose-500/15 px-3 py-1 text-[11px] font-semibold text-rose-600 dark:text-rose-300 cursor-pointer"
              >
                关闭隐私锁
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
              placeholder={lockEnabled ? '输入新 4~6 位数字修改密码' : '输入 4~6 位数字密码'}
              className="tactile-input flex-1 rounded-xl px-3.5 py-2 text-xs text-gray-900 dark:text-white"
            />
            <button
              type="button"
              onClick={() => void handleSetPin()}
              disabled={pinInput.length < 4}
              className="tactile-btn-primary shrink-0 rounded-xl px-4 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-45"
            >
              {lockEnabled ? '更新密码' : '启用锁屏'}
            </button>
          </div>
        </div>
      </CollapsibleSection>

      {/* Full Encrypted .gonote Backup & Restore */}
      <CollapsibleSection
        title="全量备份与一键恢复 (.gonote)"
        subtitle="整库导出账单、笔记、文件夹、标签、预算与提醒，支持 AES-256 加密"
        icon="cloud_done"
      >
        <div className="space-y-4">
          <input
            ref={fileInputRef}
            type="file"
            accept=".gonote,.json,application/json,*/*"
            className="hidden"
            onChange={(e) => void handleRestoreFile(e)}
          />

          {/* Export */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-gray-700 dark:text-gray-200">
              导出整库备份包
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="password"
                value={backupPassword}
                onChange={(e) => setBackupPassword(e.target.value)}
                placeholder="可选：填写加密密码（留空则明文导出）"
                className="tactile-input flex-1 rounded-xl px-3.5 py-2 text-xs text-gray-900 dark:text-white"
              />
              <button
                type="button"
                onClick={() => void handleExport()}
                disabled={exporting}
                className="tactile-btn-primary inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-[16px]">download</span>
                <span>{exporting ? '正在打包...' : '一键导出 .gonote'}</span>
              </button>
            </div>
          </div>

          {/* Restore */}
          <div className="space-y-2 border-t border-black/8 dark:border-white/10 pt-3">
            <label className="block text-xs font-semibold text-gray-700 dark:text-gray-200">
              从备份包恢复数据（自动去重合并）
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="password"
                value={restorePassword}
                onChange={(e) => setRestorePassword(e.target.value)}
                placeholder="若备份包已加密，请先在此填写解密密码"
                className="tactile-input flex-1 rounded-xl px-3.5 py-2 text-xs text-gray-900 dark:text-white"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={restoring}
                className="tactile-btn inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-gray-800 dark:text-gray-100 cursor-pointer disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-[16px]">upload</span>
                <span>{restoring ? '正在恢复...' : '选择 .gonote 恢复'}</span>
              </button>
            </div>
          </div>
        </div>
      </CollapsibleSection>
    </div>
  );
};
