/**
 * Which channels the board shows. A tiny external store kept in localStorage so
 * the toolbar, the day columns and the backlog agree without prop drilling.
 * An empty selection means "show everything". "none" stands for tasks that
 * have no channel.
 */
import * as React from "react";

const KEY = "open-sunsama-channel-filter";
const listeners = new Set<() => void>();
let selected: string[] = read();

function read(): string[] {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function write(next: string[]) {
  selected = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // The filter still works for this session without storage.
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** True when a task passes the selected channels. */
export function matchesChannelFilter(
  channelId: string | null | undefined,
  filter: readonly string[]
): boolean {
  if (filter.length === 0) return true;
  return filter.includes(channelId ?? "none");
}

export function useChannelFilter() {
  const value = React.useSyncExternalStore(subscribe, () => selected);
  const toggle = React.useCallback((id: string) => {
    write(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  }, []);
  const clear = React.useCallback(() => write([]), []);
  return { selected: value, toggle, clear };
}
