import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { folderService } from '../../services/folderService';
import { noteService } from '../../services/noteService';
import { localLedgerService } from '../../services/local/ledgerService';
import type { Folder, LedgerTransaction, Note } from '../../types';
import { formatCents } from '../../lib/export';
import { htmlToPreview } from '../../lib/preview';
import { hapticLight } from '../../lib/haptics';
import { useBackHandler } from '../../lib/backStack';

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({ open, onClose }) => {
  useBackHandler(open, onClose);
  if (!open) return null;
  return <GlobalSearchContent onClose={onClose} />;
};

const GlobalSearchContent: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [notes, setNotes] = useState<Note[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [transactions, setTransactions] = useState<LedgerTransaction[]>([]);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      noteService.getAll({ page_size: 200 }),
      folderService.getAll(),
      localLedgerService.listTransactions({ limit: 300 }),
    ])
      .then(([nRes, fRes, tRes]) => {
        if (cancelled) return;
        setNotes(nRes.notes || []);
        setFolders(fRes || []);
        setTransactions(tRes || []);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    const timer = window.setTimeout(() => inputRef.current?.focus(), 80);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const q = query.trim().toLowerCase();

  const matchedNotes = useMemo(() => {
    if (!q) return notes.slice(0, 4);
    return notes
      .filter(
        (n) =>
          n.title.toLowerCase().includes(q) ||
          (n.content || '').toLowerCase().includes(q) ||
          (n.tags || []).some((tg) => tg.name.toLowerCase().includes(q)),
      )
      .slice(0, 8);
  }, [notes, q]);

  const matchedFolders = useMemo(() => {
    if (!q) return folders.slice(0, 4);
    return folders
      .filter(
        (f) =>
          f.name.toLowerCase().includes(q) || (f.description || '').toLowerCase().includes(q),
      )
      .slice(0, 6);
  }, [folders, q]);

  const matchedTxs = useMemo(() => {
    if (!q) return transactions.slice(0, 4);
    return transactions
      .filter(
        (tx) =>
          (tx.merchant || '').toLowerCase().includes(q) ||
          (tx.note || '').toLowerCase().includes(q) ||
          (tx.category_name || '').toLowerCase().includes(q) ||
          (tx.account_name || '').toLowerCase().includes(q) ||
          formatCents(tx.amount_cents).includes(q),
      )
      .slice(0, 8);
  }, [transactions, q]);

  const jump = (path: string) => {
    hapticLight();
    onClose();
    navigate(path);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[9995] flex flex-col items-center bg-black/45 p-3 pt-[calc(env(safe-area-inset-top)+16px)] sm:p-6 backdrop-blur-md folder-overlay-backdrop-in"
      onClick={onClose}
    >
      <div
        className="liquid-glass-panel liquid-spring-in flex w-full max-w-xl max-h-[82vh] flex-col overflow-hidden rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Bar */}
        <div className="flex items-center gap-2.5 border-b border-black/8 dark:border-white/10 px-4 py-3">
          <span className="material-symbols-outlined text-primary text-[22px]">search</span>
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索笔记、账单商户/金额、文件夹..."
            className="flex-1 bg-transparent text-sm sm:text-base text-gray-900 dark:text-white placeholder-gray-400 outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="rounded-full p-1 text-gray-400 hover:text-gray-600 dark:hover:text-white cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="tactile-btn rounded-full px-3 py-1 text-xs font-medium text-gray-600 dark:text-gray-200 cursor-pointer"
          >
            关闭
          </button>
        </div>

        {/* Results */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-4">
          {loading ? (
            <div className="py-10 text-center text-xs text-gray-400">正在加载本地索引...</div>
          ) : matchedNotes.length === 0 && matchedFolders.length === 0 && matchedTxs.length === 0 ? (
            <div className="py-12 text-center">
              <span className="material-symbols-outlined text-[42px] text-gray-300 dark:text-gray-600">search_off</span>
              <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">没有找到与 “{query}” 匹配的内容</p>
            </div>
          ) : (
            <>
              {matchedNotes.length > 0 && (
                <div>
                  <div className="mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                    笔记 ({matchedNotes.length})
                  </div>
                  <div className="space-y-1.5">
                    {matchedNotes.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => jump(`/notes/${n.id}`)}
                        className="tactile-card w-full rounded-2xl px-3.5 py-2.5 text-left transition-transform active:scale-[0.985] cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-gray-900 dark:text-white truncate">{n.title}</span>
                          <span className="material-symbols-outlined text-[15px] text-gray-400">arrow_forward</span>
                        </div>
                        {n.content && (
                          <p className="mt-0.5 line-clamp-1 text-xs text-gray-500 dark:text-gray-400">
                            {n.content.startsWith('<') ? htmlToPreview(n.content, 80) : n.content}
                          </p>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {matchedTxs.length > 0 && (
                <div>
                  <div className="mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                    账单流水 ({matchedTxs.length})
                  </div>
                  <div className="space-y-1.5">
                    {matchedTxs.map((tx) => (
                      <button
                        key={tx.id}
                        type="button"
                        onClick={() => jump('/ledger')}
                        className="tactile-card flex w-full items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-left transition-transform active:scale-[0.985] cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-gray-900 dark:text-white truncate">
                            {tx.merchant || tx.category_name || '未命名流水'}
                          </div>
                          <div className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                            {tx.occurred_at.slice(0, 10)} · {tx.category_name || '未分类'}
                            {tx.note ? ` · ${tx.note}` : ''}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 text-sm font-bold font-mono ${
                            tx.tx_type === 'income' ? 'text-cyan-500' : 'text-rose-500'
                          }`}
                        >
                          {tx.tx_type === 'income' ? '+' : '-'}¥{formatCents(tx.amount_cents)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {matchedFolders.length > 0 && (
                <div>
                  <div className="mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                    文件夹 ({matchedFolders.length})
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {matchedFolders.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => jump(`/folders/${f.id}`)}
                        className="tactile-btn inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-gray-800 dark:text-gray-100 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[15px] text-primary">{f.icon || 'folder'}</span>
                        <span>{f.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};
