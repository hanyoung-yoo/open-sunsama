/**
 * A tiny global store for the reason sheet, so any place that drops or
 * finishes a task (context menu, modal, completion hook) can ask "why?"
 * without threading props. The sheet itself is mounted once in the app shell.
 */
import * as React from "react";

export type ReasonPromptKind = "wont_do" | "late";

export interface ReasonPrompt {
  kind: ReasonPromptKind;
  taskId: string;
  title: string;
  /** For "late": how the lateness was detected, shown as the subtitle. */
  detail?: string;
}

let current: ReasonPrompt | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

export function openReasonPrompt(prompt: ReasonPrompt) {
  current = prompt;
  emit();
}

export function closeReasonPrompt() {
  current = null;
  emit();
}

export function getReasonPrompt() {
  return current;
}

export function useReasonPrompt(): ReasonPrompt | null {
  return React.useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
    () => null
  );
}
