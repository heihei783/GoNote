import { useEffect, useRef } from 'react';

type BackHandler = () => void;

interface BackEntry {
  id: number;
  handler: BackHandler;
}

const stack: BackEntry[] = [];
let nextEntryId = 1;

/**
 * Push a close/dismiss callback onto the app-wide LIFO back stack.
 * Returns a cleanup function that removes the entry.
 */
export function pushBackHandler(handler: BackHandler): () => void {
  const id = nextEntryId++;
  stack.push({ id, handler });
  return () => {
    const idx = stack.findIndex((entry) => entry.id === id);
    if (idx !== -1) stack.splice(idx, 1);
  };
}

/**
 * Invokes and removes the topmost back handler if one exists.
 * Returns true when a modal/overlay consumed the back press.
 */
export function consumeTopBackHandler(): boolean {
  const top = stack.pop();
  if (!top) return false;
  try {
    top.handler();
  } catch (err) {
    console.warn('[gonote] back handler failed:', err);
  }
  return true;
}

export function hasActiveBackHandlers(): boolean {
  return stack.length > 0;
}

/**
 * Registers a back-button dismiss handler while `active` is true.
 * Used by modals, popovers, drawers, and fullscreen folder overlays so the
 * Android system back gesture always closes the topmost overlay first.
 */
export function useBackHandler(active: boolean, onBack: BackHandler): void {
  const handlerRef = useRef(onBack);
  useEffect(() => {
    handlerRef.current = onBack;
  }, [onBack]);

  useEffect(() => {
    if (!active) return;
    return pushBackHandler(() => handlerRef.current());
  }, [active]);
}
