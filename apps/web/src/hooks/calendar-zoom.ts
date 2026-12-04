import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useSyncExternalStore,
  type RefObject,
} from "react";
import { DEFAULT_HOUR_HEIGHT } from "./calendar-dnd-utils";

/**
 * Calendar zoom: pixels per hour, adjustable by pinch (trackpad wheel+ctrl,
 * iOS two-finger touch, Safari gesture events) and persisted per device.
 * Desktop and mobile layouts keep separate values.
 */
export type CalendarZoomKind = "desktop" | "mobile";

export const MIN_HOUR_HEIGHT = 24;
export const MAX_HOUR_HEIGHT = 160;
export const ZOOM_STEP = 1.25;

const STORAGE_KEYS: Record<CalendarZoomKind, string> = {
  desktop: "calendar-hour-height:desktop",
  mobile: "calendar-hour-height:mobile",
};

export function clampHourHeight(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_HOUR_HEIGHT;
  return Math.min(MAX_HOUR_HEIGHT, Math.max(MIN_HOUR_HEIGHT, Math.round(value * 10) / 10));
}

function readStored(kind: CalendarZoomKind): number {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS[kind]);
    if (raw == null) return DEFAULT_HOUR_HEIGHT;
    return clampHourHeight(Number(raw));
  } catch {
    return DEFAULT_HOUR_HEIGHT;
  }
}

const values: Partial<Record<CalendarZoomKind, number>> = {};
const listeners = new Set<() => void>();

export function getHourHeight(kind: CalendarZoomKind = "desktop"): number {
  if (values[kind] === undefined) {
    values[kind] = typeof window === "undefined" ? DEFAULT_HOUR_HEIGHT : readStored(kind);
  }
  return values[kind] as number;
}

export function setHourHeight(kind: CalendarZoomKind, next: number): void {
  const clamped = clampHourHeight(next);
  if (clamped === getHourHeight(kind)) return;
  values[kind] = clamped;
  try {
    window.localStorage.setItem(STORAGE_KEYS[kind], String(clamped));
  } catch {
    /* storage unavailable: keep in memory */
  }
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** Which zoom value descendants use; mobile views provide "mobile". */
export const CalendarZoomKindContext = createContext<CalendarZoomKind>("desktop");

/**
 * Current pixels-per-hour; re-renders on zoom. Without `kind` it follows
 * the nearest CalendarZoomKindContext (desktop by default).
 */
export function useHourHeight(kind?: CalendarZoomKind): number {
  const ctx = useContext(CalendarZoomKindContext);
  const k = kind ?? ctx;
  return useSyncExternalStore(
    subscribe,
    () => getHourHeight(k),
    () => DEFAULT_HOUR_HEIGHT
  );
}

export function useCalendarZoomControls(kind: CalendarZoomKind = "desktop") {
  const hourHeight = useHourHeight(kind);
  return {
    hourHeight,
    zoomIn: useCallback(() => setHourHeight(kind, getHourHeight(kind) * ZOOM_STEP), [kind]),
    zoomOut: useCallback(() => setHourHeight(kind, getHourHeight(kind) / ZOOM_STEP), [kind]),
    reset: useCallback(() => setHourHeight(kind, DEFAULT_HOUR_HEIGHT), [kind]),
    canZoomIn: hourHeight < MAX_HOUR_HEIGHT,
    canZoomOut: hourHeight > MIN_HOUR_HEIGHT,
    isDefault: hourHeight === DEFAULT_HOUR_HEIGHT,
  };
}

/** Label every hour while there's room, every 2 hours when cramped. */
export function hourLabelStep(hourHeight: number): 1 | 2 {
  return hourHeight < 36 ? 2 : 1;
}

export function shouldShowHourLabel(hour: number, hourHeight: number): boolean {
  return hour % hourLabelStep(hourHeight) === 0;
}

/** Wheel pinch (ctrlKey) delta -> scale factor. */
export function wheelPinchScale(deltaY: number): number {
  return Math.exp(-deltaY * 0.01);
}

/**
 * New scrollTop that keeps the time under `anchorY` (px from the viewport's
 * top edge) fixed when the hour height changes from `oldH` to `newH`.
 */
export function anchoredScrollTop(
  scrollTop: number,
  anchorY: number,
  oldH: number,
  newH: number
): number {
  const contentY = scrollTop + anchorY;
  return (contentY * newH) / oldH - anchorY;
}

/**
 * Attach pinch-to-zoom to a scroll container (the element whose scrollTop
 * scrolls the hour grid). Handles trackpad pinch (wheel+ctrl), two-finger
 * touch pinch and Safari gesture events. Page zoom is prevented only while
 * pinching over this element.
 */
export function useCalendarPinchZoom(
  ref: RefObject<HTMLElement | null>,
  kind: CalendarZoomKind = "desktop",
  /** Height of sticky header inside the scroller that covers its top edge. */
  headerOffset = 0,
  /**
   * True while two fingers mean something else: one holds a dragged block
   * and the other swipes to another period. No zooming then.
   */
  isSuspended?: () => boolean,
  /** Whether the scroller is mounted when its view changes. */
  enabled = true
) {
  // Detect a replaced node as well as a view changing its mount state.
  const target = ref.current;
  const suspendedRef = useRef(isSuspended);
  suspendedRef.current = isSuspended;
  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el) return;
    // Radix ScrollArea scrolls an inner viewport, not the root.
    const scroller =
      el.querySelector<HTMLElement>("[data-radix-scroll-area-viewport]") ?? el;

    const apply = (scale: number, clientY: number, base?: number) => {
      const oldH = getHourHeight(kind);
      const next = clampHourHeight((base ?? oldH) * scale);
      if (next === oldH) return;
      const rect = scroller.getBoundingClientRect();
      const anchorY = clientY - rect.top - headerOffset;
      const nextTop = anchoredScrollTop(scroller.scrollTop, anchorY, oldH, next);
      setHourHeight(kind, next);
      // Layout height changes on re-render; set scroll after it commits.
      requestAnimationFrame(() => {
        scroller.scrollTop = nextTop;
      });
      scroller.scrollTop = nextTop;
    };

    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      apply(wheelPinchScale(e.deltaY), e.clientY);
    };

    // Safari desktop / iOS gesture events
    let gestureBase = 0;
    const onGestureStart = (e: Event) => {
      e.preventDefault();
      gestureBase = getHourHeight(kind);
    };
    const onGestureChange = (e: Event) => {
      e.preventDefault();
      if (suspendedRef.current?.()) return;
      const g = e as Event & { scale: number; clientY?: number };
      const rect = el.getBoundingClientRect();
      apply(g.scale, g.clientY ?? rect.top + rect.height / 2, gestureBase);
    };
    const onGestureEnd = (e: Event) => e.preventDefault();

    // Two-finger touch pinch (fallback where gesture events are missing)
    let pinchStartDist = 0;
    let pinchBase = 0;
    const dist = (t: TouchList) =>
      Math.hypot(t[0]!.clientX - t[1]!.clientX, t[0]!.clientY - t[1]!.clientY);
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2 && !suspendedRef.current?.()) {
        pinchStartDist = dist(e.touches);
        pinchBase = getHourHeight(kind);
      }
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 2 || !pinchStartDist) return;
      if (suspendedRef.current?.()) {
        pinchStartDist = 0;
        return;
      }
      e.preventDefault();
      const midY = (e.touches[0]!.clientY + e.touches[1]!.clientY) / 2;
      apply(dist(e.touches) / pinchStartDist, midY, pinchBase);
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) pinchStartDist = 0;
    };

    const opts = { passive: false } as const;
    el.addEventListener("wheel", onWheel, opts);
    el.addEventListener("gesturestart", onGestureStart, opts);
    el.addEventListener("gesturechange", onGestureChange, opts);
    el.addEventListener("gestureend", onGestureEnd, opts);
    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchmove", onTouchMove, opts);
    el.addEventListener("touchend", onTouchEnd, { passive: true });
    el.addEventListener("touchcancel", onTouchEnd, { passive: true });
    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("gesturestart", onGestureStart);
      el.removeEventListener("gesturechange", onGestureChange);
      el.removeEventListener("gestureend", onGestureEnd);
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [ref, target, kind, headerOffset, enabled]);
}
