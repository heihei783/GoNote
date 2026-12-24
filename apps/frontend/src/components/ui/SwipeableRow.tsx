import React, { useRef, useState } from 'react';
import { hapticLight, hapticWarning } from '../../lib/haptics';

interface SwipeableRowProps {
  children: React.ReactNode;
  onDelete: () => void;
  deleteLabel?: string;
  className?: string;
}

const ACTION_WIDTH = 76;

export const SwipeableRow: React.FC<SwipeableRowProps> = ({
  children,
  onDelete,
  deleteLabel = '删除',
  className = '',
}) => {
  const [offsetX, setOffsetX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startRef = useRef<{ x: number; y: number; base: number; locked: 'x' | 'y' | null }>({
    x: 0,
    y: 0,
    base: 0,
    locked: null,
  });

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.touches[0];
    if (!t) return;
    startRef.current = { x: t.clientX, y: t.clientY, base: offsetX, locked: null };
    setDragging(true);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.touches[0];
    if (!t) return;
    const dx = t.clientX - startRef.current.x;
    const dy = t.clientY - startRef.current.y;

    if (!startRef.current.locked) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      startRef.current.locked = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    }
    if (startRef.current.locked !== 'x') return;

    const raw = startRef.current.base + dx;
    const clamped = Math.max(-ACTION_WIDTH - 24, Math.min(0, raw));
    setOffsetX(clamped);
  };

  const handleTouchEnd = () => {
    setDragging(false);
    if (offsetX < -ACTION_WIDTH * 0.45) {
      if (offsetX > -ACTION_WIDTH) hapticLight();
      setOffsetX(-ACTION_WIDTH);
    } else {
      setOffsetX(0);
    }
  };

  const triggerDelete = () => {
    hapticWarning();
    setOffsetX(0);
    onDelete();
  };

  const revealProgress = Math.min(1, Math.max(0, -offsetX / 24));

  return (
    <div data-swipe-ignore="true" className={`relative overflow-hidden rounded-2xl ${className}`}>
      {/* Revealed Delete Action Behind Row (hidden at rest so it never bleeds through) */}
      <div
        style={{
          opacity: revealProgress,
          pointerEvents: offsetX < -20 ? 'auto' : 'none',
        }}
        className="absolute inset-y-0 right-0 flex items-center justify-end bg-gradient-to-l from-rose-500 to-red-500 px-3 transition-opacity duration-100"
      >
        <button
          type="button"
          onClick={triggerDelete}
          className="flex flex-col items-center justify-center gap-0.5 px-2.5 py-1.5 text-white text-xs font-semibold cursor-pointer active:scale-95 transition-transform"
        >
          <span className="material-symbols-outlined text-[18px]">delete</span>
          <span>{deleteLabel}</span>
        </button>
      </div>

      {/* Foreground Sliding Content */}
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        onClick={() => {
          if (offsetX !== 0) setOffsetX(0);
        }}
        style={{
          transform: `translate3d(${offsetX}px, 0, 0)`,
          transition: dragging ? 'none' : 'transform 0.28s cubic-bezier(0.22, 1.12, 0.36, 1)',
        }}
        className="relative z-10"
      >
        {children}
      </div>
    </div>
  );
};
