import * as React from "react";

/**
 * One shared clock for progress displays: every subscriber re-renders on
 * the same 15-second tick (and when the tab comes back), instead of each
 * block running its own interval.
 */
const TICK_MS = 15_000;
let now = Date.now();
const listeners = new Set<() => void>();
let timer: number | undefined;

function tick() {
  now = Date.now();
  for (const l of listeners) l();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    tick();
    timer = window.setInterval(tick, TICK_MS);
    document.addEventListener("visibilitychange", tick);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    }
  };
}

export function useClock(): number {
  return React.useSyncExternalStore(subscribe, () => now, () => now);
}
