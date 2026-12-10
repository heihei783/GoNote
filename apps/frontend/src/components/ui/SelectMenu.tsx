import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/utils';

export interface SelectOption {
  value: string;
  label: string;
  description?: string;
}

interface SelectMenuProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  disabled?: boolean;
  compact?: boolean;
  align?: 'left' | 'right';
  ariaLabel?: string;
  className?: string;
  triggerClassName?: string;
}

interface MenuPosition {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
  minWidth: number;
  maxHeight: number;
}

export function SelectMenu({
  value,
  onChange,
  options,
  placeholder = '请选择',
  disabled = false,
  compact = false,
  align = 'left',
  ariaLabel,
  className,
  triggerClassName,
}: SelectMenuProps) {
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<MenuPosition | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const selected = options.find((o) => o.value === value);

  const updatePosition = useCallback(() => {
    const el = rootRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUpward = spaceBelow < 180 && spaceAbove > spaceBelow;

    const pos: MenuPosition = {
      minWidth: Math.max(rect.width, 160),
      maxHeight: Math.min(280, Math.max(120, openUpward ? spaceAbove : spaceBelow)),
    };
    if (openUpward) {
      pos.bottom = window.innerHeight - rect.top + 6;
    } else {
      pos.top = rect.bottom + 6;
    }
    if (align === 'right') {
      pos.right = Math.max(8, window.innerWidth - rect.right);
    } else {
      pos.left = Math.max(8, Math.min(rect.left, window.innerWidth - pos.minWidth - 8));
    }
    setMenuPos(pos);
  }, [align]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (
        rootRef.current &&
        !rootRef.current.contains(target) &&
        (!menuRef.current || !menuRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onReposition = () => updatePosition();
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown, { passive: true });
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onReposition);
    window.addEventListener('scroll', onReposition, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onReposition);
      window.removeEventListener('scroll', onReposition, true);
    };
  }, [open, updatePosition]);

  const menuContent =
    open && menuPos ? (
      <div
        ref={menuRef}
        role="listbox"
        style={{
          position: 'fixed',
          top: menuPos.top,
          bottom: menuPos.bottom,
          left: menuPos.left,
          right: menuPos.right,
          minWidth: menuPos.minWidth,
          maxHeight: menuPos.maxHeight,
          touchAction: 'pan-y',
        }}
        className="z-[9999] max-w-[min(22rem,calc(100vw-1rem))] rounded-2xl border border-purple-200/80 dark:border-white/15 bg-white/95 dark:bg-[#1B163C]/95 p-1.5 text-gray-900 dark:text-white shadow-2xl shadow-purple-950/20 dark:shadow-black/60 backdrop-blur-xl overflow-y-auto overscroll-contain"
      >
        {options.map((opt) => {
          const active = opt.value === value;
          return (
            <button
              key={opt.value}
              type="button"
              role="option"
              aria-selected={active}
              onClick={() => {
                onChange(opt.value);
                setOpen(false);
              }}
              className={cn(
                'flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors cursor-pointer',
                active
                  ? 'bg-primary/15 dark:bg-primary/25 text-primary dark:text-white font-semibold'
                  : 'text-gray-700 dark:text-gray-200 hover:bg-purple-50 dark:hover:bg-white/10',
              )}
            >
              <div className="min-w-0">
                <div className={cn('truncate', compact ? 'text-xs font-medium' : 'text-sm')}>
                  {opt.label}
                </div>
                {opt.description && (
                  <div className="text-[11px] text-gray-400 whitespace-normal leading-snug mt-0.5">
                    {opt.description}
                  </div>
                )}
              </div>
              {active && (
                <span className="material-symbols-outlined text-[16px] text-primary shrink-0">
                  check
                </span>
              )}
            </button>
          );
        })}
      </div>
    ) : null;

  return (
    <div ref={rootRef} className={cn('relative', className)}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'flex w-full items-center justify-between gap-2 rounded-xl border border-border-light dark:border-white/15 bg-white/80 dark:bg-[#241E4E]/90 text-left text-gray-900 dark:text-white backdrop-blur-md transition-all focus:outline-none focus:ring-2 focus:ring-primary/70 disabled:opacity-40 cursor-pointer',
          compact ? 'px-3 py-1.5 text-xs font-medium' : 'px-3.5 py-2.5 text-sm',
          triggerClassName,
        )}
      >
        <span className="truncate">{selected ? selected.label : placeholder}</span>
        <span
          className={cn(
            'material-symbols-outlined shrink-0 text-gray-400 transition-transform duration-200',
            compact ? 'text-[16px]' : 'text-[18px]',
            open && 'rotate-180',
          )}
        >
          expand_more
        </span>
      </button>

      {typeof document !== 'undefined' && menuContent ? createPortal(menuContent, document.body) : null}
    </div>
  );
}
