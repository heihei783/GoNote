import { useRef } from 'react';
import type React from 'react';

export interface HorizontalSwipeOptions {
  onSwipeLeft?: () => void;
  onSwipeRight?: () => void;
  threshold?: number;
  disabled?: boolean;
}

function isInsideInteractiveOrScrollable(target: EventTarget | null): boolean {
  let el = target instanceof HTMLElement ? target : null;
  while (el) {
    const tag = el.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (el.dataset.swipeIgnore === 'true') return true;
    // Skip horizontally scrollable containers (like chip strips)
    const style = window.getComputedStyle(el);
    if (
      (style.overflowX === 'auto' || style.overflowX === 'scroll') &&
      el.scrollWidth > el.clientWidth + 4
    ) {
      return true;
    }
    el = el.parentElement;
  }
  return false;
}

/**
 * Conflict-free horizontal swipe gesture hook for Android-native tab/view switching.
 * Ignores vertical scrolls, inputs, SwipeableRow items, and horizontal scroll strips.
 */
export function useHorizontalSwipe({
  onSwipeLeft,
  onSwipeRight,
  threshold = 56,
  disabled = false,
}: HorizontalSwipeOptions) {
  const startRef = useRef<{
    x: number;
    y: number;
    time: number;
    ignored: boolean;
    locked: 'x' | 'y' | null;
  }>({
    x: 0,
    y: 0,
    time: 0,
    ignored: false,
    locked: null,
  });

  const onTouchStart = (e: React.TouchEvent) => {
    if (disabled || e.touches.length !== 1) {
      startRef.current.ignored = true;
      return;
    }
    const t = e.touches[0];
    // Ignore Android system edge-back zone (within 22px of left/right screen edges)
    const edgeZone = 22;
    const nearEdge =
      typeof window !== 'undefined' &&
      (t.clientX < edgeZone || t.clientX > window.innerWidth - edgeZone);

    startRef.current = {
      x: t.clientX,
      y: t.clientY,
      time: performance.now(),
      ignored: nearEdge || isInsideInteractiveOrScrollable(e.target),
      locked: null,
    };
  };

  const onTouchMove = (e: React.TouchEvent) => {
    if (startRef.current.ignored || e.touches.length !== 1) return;
    const t = e.touches[0];
    const dx = t.clientX - startRef.current.x;
    const dy = t.clientY - startRef.current.y;
    if (!startRef.current.locked) {
      if (Math.abs(dx) < 12 && Math.abs(dy) < 12) return;
      startRef.current.locked = Math.abs(dx) > Math.abs(dy) * 1.35 ? 'x' : 'y';
    }
  };

  const onTouchEnd = (e: React.TouchEvent) => {
    if (startRef.current.ignored || startRef.current.locked !== 'x') return;
    const t = e.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - startRef.current.x;
    const elapsed = performance.now() - startRef.current.time;
    const effectiveThreshold = elapsed < 260 ? Math.min(threshold, 44) : threshold;

    if (dx <= -effectiveThreshold) {
      onSwipeLeft?.();
    } else if (dx >= effectiveThreshold) {
      onSwipeRight?.();
    }
  };

  return { onTouchStart, onTouchMove, onTouchEnd };
}
