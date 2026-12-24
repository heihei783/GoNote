import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { noteService } from '../../services/noteService';
import { localLedgerService } from '../../services/local/ledgerService';
import type { LedgerTransaction, Note } from '../../types';
import { formatCents } from '../../lib/export';
import { getNoteWeather } from '../../lib/weather';
import { WeatherIcon } from './WeatherIcon';
import { hapticLight } from '../../lib/haptics';
import { useBackHandler } from '../../lib/backStack';

interface CalendarJournalModalProps {
  open: boolean;
  onClose: () => void;
}

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

function toDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const CalendarJournalModal: React.FC<CalendarJournalModalProps> = ({ open, onClose }) => {
  useBackHandler(open, onClose);
  const navigate = useNavigate();
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDay, setSelectedDay] = useState(() => toDateKey(new Date()));
  const [notes, setNotes] = useState<Note[]>([]);
  const [transactions, setTransactions] = useState<LedgerTransaction[]>([]);

  const monthKey = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`;

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void Promise.all([
      noteService.getAll({ page_size: 200 }),
      localLedgerService.listTransactions({ month: monthKey, limit: 500 }),
    ]).then(([nRes, tRes]) => {
      if (cancelled) return;
      setNotes(nRes.notes || []);
      setTransactions(tRes || []);
    });
    return () => {
      cancelled = true;
    };
  }, [open, monthKey]);

  const { dayStats, maxExpenseCents } = useMemo(() => {
    const map = new Map<
      string,
      { expenseCents: number; incomeCents: number; notes: Note[]; txs: LedgerTransaction[] }
    >();
    const ensure = (k: string) => {
      let entry = map.get(k);
      if (!entry) {
        entry = { expenseCents: 0, incomeCents: 0, notes: [], txs: [] };
        map.set(k, entry);
      }
      return entry;
    };

    for (const tx of transactions) {
      const k = tx.occurred_at.slice(0, 10);
      const entry = ensure(k);
      entry.txs.push(tx);
      if (tx.tx_type === 'expense') entry.expenseCents += tx.amount_cents;
      else if (tx.tx_type === 'income') entry.incomeCents += tx.amount_cents;
    }

    for (const n of notes) {
      const k = (n.created_at || n.updated_at).slice(0, 10);
      if (!k.startsWith(monthKey)) continue;
      ensure(k).notes.push(n);
    }

    let maxExp = 0;
    for (const v of map.values()) {
      if (v.expenseCents > maxExp) maxExp = v.expenseCents;
    }
    return { dayStats: map, maxExpenseCents: maxExp };
  }, [notes, transactions, monthKey]);

  const cells = useMemo(() => {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const firstWeekday = new Date(year, month, 1).getDay();
    const totalDays = new Date(year, month + 1, 0).getDate();
    const out: Array<{ key: string; day: number } | null> = [];
    for (let i = 0; i < firstWeekday; i++) out.push(null);
    for (let d = 1; d <= totalDays; d++) {
      out.push({
        key: `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
        day: d,
      });
    }
    return out;
  }, [cursor]);

  if (!open) return null;

  const selectedEntry = dayStats.get(selectedDay);
  const shiftMonth = (delta: number) => {
    hapticLight();
    setCursor((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1));
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[9995] flex flex-col bg-black/45 p-3 pt-[calc(env(safe-area-inset-top)+12px)] pb-[calc(env(safe-area-inset-bottom)+12px)] sm:p-6 backdrop-blur-md folder-overlay-backdrop-in"
      onClick={onClose}
    >
      <div
        className="liquid-glass-panel liquid-spring-in mx-auto flex h-full w-full max-w-2xl flex-col overflow-hidden rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-black/8 dark:border-white/10 px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-primary text-[22px]">calendar_month</span>
            <h3 className="text-base font-bold text-gray-900 dark:text-white">手账日历与消费热力</h3>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="frosted-squircle-light flex h-8 w-8 items-center justify-center rounded-full text-gray-600 dark:text-gray-200 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">chevron_left</span>
            </button>
            <span className="min-w-[82px] text-center font-mono text-xs font-bold text-gray-900 dark:text-white">
              {monthKey}
            </span>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="frosted-squircle-light flex h-8 w-8 items-center justify-center rounded-full text-gray-600 dark:text-gray-200 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">chevron_right</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="frosted-squircle-light ml-1 flex h-8 w-8 items-center justify-center rounded-full text-gray-600 dark:text-gray-200 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-4">
          {/* Calendar Grid */}
          <div>
            <div className="mb-1.5 grid grid-cols-7 text-center text-[11px] font-semibold text-gray-400">
              {WEEKDAYS.map((w) => (
                <div key={w}>{w}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {cells.map((cell, idx) => {
                if (!cell) return <div key={`blank-${idx}`} />;
                const stat = dayStats.get(cell.key);
                const heat =
                  stat && stat.expenseCents > 0 && maxExpenseCents > 0
                    ? Math.max(0.16, Math.min(0.85, stat.expenseCents / maxExpenseCents))
                    : 0;
                const isSelected = selectedDay === cell.key;

                return (
                  <button
                    key={cell.key}
                    type="button"
                    onClick={() => {
                      hapticLight();
                      setSelectedDay(cell.key);
                    }}
                    style={
                      heat > 0
                        ? { backgroundColor: `rgba(244, 63, 94, ${(heat * 0.28).toFixed(2)})` }
                        : undefined
                    }
                    className={`relative flex min-h-[54px] flex-col items-center justify-between rounded-2xl p-1.5 text-xs transition-all cursor-pointer ${
                      isSelected
                        ? 'ring-2 ring-primary bg-primary/15 dark:bg-primary/25 font-bold'
                        : 'bg-black/[0.03] dark:bg-white/[0.05] hover:bg-black/[0.06] dark:hover:bg-white/10'
                    }`}
                  >
                    <span className="text-[11px] text-gray-900 dark:text-white">{cell.day}</span>
                    <div className="flex flex-col items-center gap-0.5 leading-none">
                      {stat && stat.expenseCents > 0 && (
                        <span className="text-[9px] font-mono text-rose-600 dark:text-rose-300">
                          -{(stat.expenseCents / 100).toFixed(0)}
                        </span>
                      )}
                      {stat && stat.incomeCents > 0 && (
                        <span className="text-[9px] font-mono text-cyan-600 dark:text-cyan-300">
                          +{(stat.incomeCents / 100).toFixed(0)}
                        </span>
                      )}
                    </div>
                    {stat && stat.notes.length > 0 && (
                      <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-primary" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Day Details */}
          <div className="rounded-3xl bg-black/[0.03] dark:bg-white/[0.05] p-3.5 sm:p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold font-mono text-gray-800 dark:text-gray-100">{selectedDay}</span>
              {selectedEntry && (
                <div className="flex items-center gap-2.5 text-[11px] font-mono">
                  <span className="text-cyan-600 dark:text-cyan-300">
                    收 +¥{formatCents(selectedEntry.incomeCents)}
                  </span>
                  <span className="text-rose-600 dark:text-rose-300">
                    支 -¥{formatCents(selectedEntry.expenseCents)}
                  </span>
                </div>
              )}
            </div>

            {!selectedEntry || (selectedEntry.notes.length === 0 && selectedEntry.txs.length === 0) ? (
              <p className="py-4 text-center text-xs text-gray-400">这一天还没有账单或笔记记录</p>
            ) : (
              <>
                {selectedEntry.notes.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-gray-400">当日笔记</div>
                    {selectedEntry.notes.map((n) => {
                      const weather = getNoteWeather(n.id);
                      return (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            onClose();
                            navigate(`/notes/${n.id}`);
                          }}
                          className="tactile-card flex w-full items-center justify-between gap-2 rounded-2xl px-3 py-2 text-left cursor-pointer"
                        >
                          <span className="text-xs font-semibold text-gray-900 dark:text-white truncate">{n.title}</span>
                          {weather && (
                            <span className="inline-flex shrink-0 items-center gap-1 text-[10px] text-sky-600 dark:text-sky-300">
                              <WeatherIcon kind={weather.kind} size={14} />
                              {weather.temperatureC}°C
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {selectedEntry.txs.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-gray-400">当日账单</div>
                    {selectedEntry.txs.map((tx) => (
                      <div
                        key={tx.id}
                        className="tactile-card flex items-center justify-between gap-2 rounded-2xl px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-gray-900 dark:text-white truncate">
                            {tx.merchant || tx.category_name || '流水'}
                          </div>
                          {tx.note && (
                            <div className="text-[10px] text-gray-500 dark:text-gray-400 truncate">{tx.note}</div>
                          )}
                        </div>
                        <span
                          className={`shrink-0 font-mono font-bold ${
                            tx.tx_type === 'income' ? 'text-cyan-500' : 'text-rose-500'
                          }`}
                        >
                          {tx.tx_type === 'income' ? '+' : '-'}¥{formatCents(tx.amount_cents)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
};
