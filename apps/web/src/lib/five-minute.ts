/**
 * "5분만": the one five-minute try that is running, shared by every button
 * and the floating countdown. Kept in localStorage so a reload, a second tab
 * or a push tap still knows when the five minutes end.
 */
import * as React from "react";

export interface FiveMinuteRun {
  taskId: string;
  title: string;
  /** ISO instant the five minutes end. */
  endsAt: string;
  /** Scheduled server push to cancel once answered in the app. */
  jobId: string | null;
}

export const FIVE_MINUTES_MS = 5 * 60 * 1000;
const STORAGE_KEY = "hy.five-minute";

let current: FiveMinuteRun | null = read();
const listeners = new Set<() => void>();

function read(): FiveMinuteRun | null {
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const run = JSON.parse(raw) as FiveMinuteRun;
    return run && typeof run.taskId === "string" && typeof run.endsAt === "string" ? run : null;
  } catch {
    return null;
  }
}

function write(run: FiveMinuteRun | null) {
  current = run;
  try {
    if (run) localStorage.setItem(STORAGE_KEY, JSON.stringify(run));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Private mode: the run still lives for this page.
  }
  for (const l of listeners) l();
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key !== STORAGE_KEY) return;
    current = read();
    for (const l of listeners) l();
  });
}

export function getFiveMinuteRun(): FiveMinuteRun | null {
  return current;
}

export function setFiveMinuteRun(run: FiveMinuteRun | null): void {
  write(run);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useFiveMinuteRun(): FiveMinuteRun | null {
  return React.useSyncExternalStore(subscribe, getFiveMinuteRun, () => null);
}

/** Milliseconds left, never below zero. */
export function remainingMs(run: Pick<FiveMinuteRun, "endsAt">, now = Date.now()): number {
  return Math.max(0, new Date(run.endsAt).getTime() - now);
}

/** 263000 → "4:23". */
export function formatCountdown(ms: number): string {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** The deep-link actions a push can carry, read from the URL. */
export type FiveMinuteLink = { taskId: string; action: "offer" | "check" } | null;

export function readFiveMinuteLink(search: string): FiveMinuteLink {
  const params = new URLSearchParams(search);
  const taskId = params.get("task");
  if (!taskId) return null;
  if (params.get("start5") === "1") return { taskId, action: "offer" };
  if (params.get("five") === "check") return { taskId, action: "check" };
  return null;
}
