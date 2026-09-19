import type { TouchEvent } from 'react';

export const ALT_SWIPE_THRESHOLD_PX = 44;
export const SWIPE_HINT_STORAGE_KEY = 'meditate-alt-swipe-count';
export const SWIPE_HINT_EVENT = 'meditate-alt-swipe-count';

export function readAltSwipeCount(): number {
  try {
    const n = Number(localStorage.getItem(SWIPE_HINT_STORAGE_KEY));
    return Number.isFinite(n) && n >= 0 ? n : 0;
  } catch {
    return 0;
  }
}

export function recordAltSwipeGesture(): number {
  const total = readAltSwipeCount() + 1;
  try {
    localStorage.setItem(SWIPE_HINT_STORAGE_KEY, String(total));
  } catch {
    /* ponytail: private mode / quota */
  }
  window.dispatchEvent(new Event(SWIPE_HINT_EVENT));
  return total;
}

type SwipeHandlerOptions = {
  stopPropagation?: boolean;
  recordGesture?: boolean;
};

function createAxisSwipeHandlers(
  axis: 'x' | 'y',
  onSwipe: (direction: -1 | 1) => void,
  touchStart: { current: number | null },
  options: SwipeHandlerOptions = {},
): {
  onTouchStart: (e: TouchEvent) => void;
  onTouchEnd: (e: TouchEvent) => void;
} {
  const { stopPropagation = false, recordGesture = false } = options;

  return {
    onTouchStart: (e) => {
      if (stopPropagation) e.stopPropagation();
      const point = e.touches[0];
      touchStart.current = point ? (axis === 'x' ? point.clientX : point.clientY) : null;
    },
    onTouchEnd: (e) => {
      if (stopPropagation) e.stopPropagation();
      if (touchStart.current == null) return;
      const point = e.changedTouches[0];
      const end = point ? (axis === 'x' ? point.clientX : point.clientY) : touchStart.current;
      const delta = end - touchStart.current;
      if (Math.abs(delta) >= ALT_SWIPE_THRESHOLD_PX) {
        onSwipe(delta < 0 ? 1 : -1);
        if (recordGesture) recordAltSwipeGesture();
      }
      touchStart.current = null;
    },
  };
}

export function createHorizontalSwipeHandlers(
  onSwipe: (direction: -1 | 1) => void,
  touchStartX: { current: number | null },
  options?: SwipeHandlerOptions,
) {
  return createAxisSwipeHandlers('x', onSwipe, touchStartX, options);
}

export function createVerticalSwipeHandlers(
  onSwipe: (direction: -1 | 1) => void,
  touchStartY: { current: number | null },
  options?: SwipeHandlerOptions,
) {
  return createAxisSwipeHandlers('y', onSwipe, touchStartY, options);
}
