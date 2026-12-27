import React, {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState} from 'react';

/**
 * Crossfade icons with a gentle blur + scale swap so state changes
 * (Play/Square, Sun/Moon, Star/Unstar, Bookmark, Menu/Close) feel continuous.
 */
export function BlurIconSwap({
  stateKey,
  children,
  className = '',
}: {
  stateKey: string | number | boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      key={String(stateKey)}
      className={`dtd-blur-swap inline-flex items-center justify-center ${className}`}
    >
      {children}
    </span>
  );
}

/**
 * Long-press hook for "Hold for shortcuts" without cluttering primary controls.
 * Cancels cleanly if the pointer moves beyond 10px (e.g. during scrolling/swiping).
 */
export function useLongPress(
  onLongPress: (anchorEl: HTMLElement | null) => void,
  {delay = 420}: {delay?: number} = {},
) {
  const timerRef = useRef<number | null>(null);
  const startPosRef = useRef<{x: number; y: number} | null>(null);
  const triggeredRef = useRef(false);
  const targetRef = useRef<HTMLElement | null>(null);

  const clear = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    startPosRef.current = null;
  }, []);

  useEffect(() => clear, [clear]);

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      triggeredRef.current = false;
      targetRef.current = e.currentTarget;
      startPosRef.current = {x: e.clientX, y: e.clientY};
      timerRef.current = window.setTimeout(() => {
        triggeredRef.current = true;
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          try {
            navigator.vibrate(12);
          } catch {
            // Optional haptic cue
          }
        }
        onLongPress(targetRef.current);
      }, delay);
    },
    [delay, onLongPress],
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (!startPosRef.current) return;
      const dx = e.clientX - startPosRef.current.x;
      const dy = e.clientY - startPosRef.current.y;
      if (Math.hypot(dx, dy) > 10) clear();
    },
    [clear],
  );

  const consumeIfLongPressed = useCallback((e?: React.MouseEvent | React.PointerEvent) => {
    if (triggeredRef.current) {
      triggeredRef.current = false;
      e?.preventDefault();
      e?.stopPropagation();
      return true;
    }
    return false;
  }, []);

  return {
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: clear,
      onPointerCancel: clear,
      onPointerLeave: clear,
    },
    consumeIfLongPressed,
  };
}

/**
 * Compute a safe viewport-relative origin string so a detail modal/reader
 * can expand smoothly directly out of the tapped card/element.
 */
export function getMorphOrigin(rect: DOMRect | null | undefined): string {
  if (!rect || typeof window === 'undefined') return 'center center';
  const cx = Math.max(0, Math.min(window.innerWidth, rect.left + rect.width / 2));
  const cy = Math.max(0, Math.min(window.innerHeight, rect.top + rect.height / 2));
  return `${Math.round(cx)}px ${Math.round(cy)}px`;
}

/**
 * Unified horizontal "Swipe back anywhere" gesture for readers & modals.
 * Ignores touches starting inside interactive controls, iframes, or maps.
 */
export function useSwipeBack(onDismiss: () => void, {threshold = 88}: {threshold?: number} = {}) {
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startRef = useRef<{x: number; y: number} | null>(null);
  const draggingRef = useRef(false);

  const reset = useCallback(() => {
    startRef.current = null;
    draggingRef.current = false;
    setDragging(false);
    setDragX(0);
  }, []);

  const onTouchStart = useCallback((e: React.TouchEvent<HTMLElement>) => {
    if (e.touches.length !== 1) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('iframe, button, a, input, textarea, select, .leaflet-container, [data-no-swipe-back="true"]')) {
      return;
    }
    const t = e.touches[0];
    startRef.current = {x: t.clientX, y: t.clientY};
  }, []);

  const onTouchMove = useCallback((e: React.TouchEvent<HTMLElement>) => {
    if (!startRef.current) return;
    const t = e.touches[0];
    if (!t) return;
    const dx = t.clientX - startRef.current.x;
    const dy = t.clientY - startRef.current.y;
    if (!draggingRef.current) {
      if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) {
        startRef.current = null;
        return;
      }
      if (dx > 12 && dx > Math.abs(dy) * 1.15) {
        draggingRef.current = true;
        setDragging(true);
      } else {
        return;
      }
    }
    setDragX(Math.max(0, dx));
  }, []);

  const onTouchEnd = useCallback(() => {
    if (draggingRef.current && dragX > threshold) {
      reset();
      onDismiss();
      return;
    }
    reset();
  }, [dragX, onDismiss, reset, threshold]);

  return {
    dragX,
    dragging,
    handlers: {
      onTouchStart,
      onTouchMove,
      onTouchEnd,
      onTouchCancel: reset,
    },
    backdropOpacity: Math.max(0.14, 0.55 - dragX / 520),
    transform: dragX > 0 ? `translate3d(${dragX}px, 0, 0)` : undefined,
    transition: dragging ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
  };
}

/**
 * Vertical drag-down-to-dismiss gesture for mobile bottom sheets (Command Palette, Quick Note).
 */
export function useSheetDrag(onDismiss: () => void, {threshold = 80}: {threshold?: number} = {}) {
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startRef = useRef<{x: number; y: number} | null>(null);
  const draggingRef = useRef(false);

  const reset = useCallback(() => {
    startRef.current = null;
    draggingRef.current = false;
    setDragging(false);
    setDragY(0);
  }, []);

  const onTouchStart = useCallback((e: React.TouchEvent<HTMLElement>) => {
    if (e.touches.length !== 1) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, button')) return;
    const scrollParent = target?.closest('.dtd-rubber-scroll') as HTMLElement | null;
    if (scrollParent && scrollParent.scrollTop > 0) return;
    const t = e.touches[0];
    startRef.current = {x: t.clientX, y: t.clientY};
  }, []);

  const onTouchMove = useCallback((e: React.TouchEvent<HTMLElement>) => {
    if (!startRef.current) return;
    const t = e.touches[0];
    if (!t) return;
    const dx = t.clientX - startRef.current.x;
    const dy = t.clientY - startRef.current.y;
    if (!draggingRef.current) {
      if (dy < 0 || Math.abs(dx) > Math.abs(dy)) {
        if (Math.abs(dx) > 10 || dy < -10) startRef.current = null;
        return;
      }
      if (dy > 10) {
        draggingRef.current = true;
        setDragging(true);
      } else {
        return;
      }
    }
    setDragY(Math.max(0, dy));
  }, []);

  const onTouchEnd = useCallback(() => {
    if (draggingRef.current && dragY > threshold) {
      reset();
      onDismiss();
      return;
    }
    reset();
  }, [dragY, onDismiss, reset, threshold]);

  return {
    dragY,
    dragging,
    handlers: {
      onTouchStart,
      onTouchMove,
      onTouchEnd,
      onTouchCancel: reset,
    },
    transform: dragY > 0 ? `translate3d(0, ${dragY}px, 0)` : undefined,
    transition: dragging ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
  };
}

/**
 * Tactile rubber-band overscroll physics for scrollable lists & readers.
 * Adds gentle damped resistance past the top or bottom scroll boundary on every browser.
 */
export function useRubberBand<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const startYRef = useRef<number | null>(null);
  const pullRef = useRef(0);
  const [pullY, setPullY] = useState(0);
  const [releasing, setReleasing] = useState(false);

  const onTouchStart = useCallback((e: React.TouchEvent<HTMLElement>) => {
    if (e.touches.length !== 1) return;
    startYRef.current = e.touches[0].clientY;
    setReleasing(false);
  }, []);

  const onTouchMove = useCallback((e: React.TouchEvent<HTMLElement>) => {
    const el = ref.current;
    if (!el || startYRef.current === null) return;
    const dy = e.touches[0].clientY - startYRef.current;
    const atTop = el.scrollTop <= 0;
    const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 1;
    if ((atTop && dy > 0) || (atBottom && dy < 0)) {
      const sign = dy > 0 ? 1 : -1;
      // Logarithmic rubber-band damping (caps gracefully around ~42px)
      const damped = sign * Math.min(42, Math.pow(Math.abs(dy), 0.72) * 1.4);
      pullRef.current = damped;
      setPullY(damped);
    } else if (pullRef.current !== 0) {
      pullRef.current = 0;
      setPullY(0);
    }
  }, []);

  const onTouchEnd = useCallback(() => {
    startYRef.current = null;
    if (pullRef.current !== 0) {
      pullRef.current = 0;
      setReleasing(true);
      setPullY(0);
    }
  }, []);

  const style: React.CSSProperties = {
    transform: pullY !== 0 ? `translate3d(0, ${pullY.toFixed(1)}px, 0)` : undefined,
    transition: releasing ? 'transform 340ms cubic-bezier(0.22, 1.4, 0.36, 1)' : 'none',
    willChange: pullY !== 0 ? 'transform' : undefined,
  };

  return {
    ref,
    style,
    handlers: {
      onTouchStart,
      onTouchMove,
      onTouchEnd,
      onTouchCancel: onTouchEnd,
    },
  };
}

/**
 * Context connecting the scrolling canvas, compacting top bars,
 * collapsing editorial ScreenHeader titles, and global focus staging.
 */
interface ScrollChromeValue {
  scrolled: boolean;
  collapsedTitle: string | null;
  setCollapsedTitle: (title: string | null) => void;
  titleProgress: number; // 0 = expanded, 1 = fully collapsed into top bar
  setTitleProgress: (p: number) => void;
  hasStagedOverlay: boolean;
  registerOverlay: (id: string, active: boolean) => void;
}

const ScrollChromeContext = createContext<ScrollChromeValue>({
  scrolled: false,
  collapsedTitle: null,
  setCollapsedTitle: () => {},
  titleProgress: 0,
  setTitleProgress: () => {},
  hasStagedOverlay: false,
  registerOverlay: () => {},
});

export function ScrollChromeProvider({
  scrolled,
  children,
}: {
  scrolled: boolean;
  children: React.ReactNode;
}) {
  const [collapsedTitle, setCollapsedTitle] = useState<string | null>(null);
  const [titleProgress, setTitleProgress] = useState(0);
  const [activeOverlays, setActiveOverlays] = useState<string[]>([]);

  const registerOverlay = useCallback((id: string, active: boolean) => {
    setActiveOverlays((prev) => {
      const exists = prev.includes(id);
      if (active && !exists) return [...prev, id];
      if (!active && exists) return prev.filter((item) => item !== id);
      return prev;
    });
  }, []);

  const hasStagedOverlay = activeOverlays.length > 0;

  const value = useMemo(
    () => ({
      scrolled,
      collapsedTitle,
      setCollapsedTitle,
      titleProgress,
      setTitleProgress,
      hasStagedOverlay,
      registerOverlay,
    }),
    [scrolled, collapsedTitle, titleProgress, hasStagedOverlay, registerOverlay],
  );

  return <ScrollChromeContext.Provider value={value}>{children}</ScrollChromeContext.Provider>;
}

export function useScrollChrome() {
  return useContext(ScrollChromeContext);
}

/**
 * Notify the workspace shell when a modal, detail reader, or sheet is open
 * so the background workspace dims and recedes smoothly ("Stage the focus").
 */
export function useFocusStage(id: string, active: boolean) {
  const {registerOverlay} = useScrollChrome();
  useEffect(() => {
    registerOverlay(id, active);
    return () => registerOverlay(id, false);
  }, [id, active, registerOverlay]);
}
