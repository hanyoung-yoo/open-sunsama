import { format } from "date-fns";

/** Shown when an edit can't reach the server. */
export const OFFLINE_SAVE_MESSAGE = "오프라인이라 저장하지 못했어요";

/**
 * Thrown in place of a write request while offline. The calendar's edits
 * never get here: they wait in the offline queue (`offline-queue.ts`).
 * Any other write fails at once; its hook rolls back and shows this.
 */
export class OfflineSaveError extends Error {
  constructor() {
    super(OFFLINE_SAVE_MESSAGE);
    this.name = "OfflineSaveError";
  }
}

/** The HTTP method of a fetch call, upper-case. */
export function requestMethod(input: RequestInfo | URL, init?: RequestInit): string {
  const method =
    init?.method ?? (typeof Request !== "undefined" && input instanceof Request ? input.method : "GET");
  return method.toUpperCase();
}

/** Reads are left to React Query; writes fail fast while offline. */
export function refusesOffline(method: string, online: boolean): boolean {
  return !online && method !== "GET" && method !== "HEAD";
}

/**
 * `fetch` that refuses writes while the device is offline, and reports a
 * write that failed because the network dropped as the same offline error.
 */
export function offlineAwareFetch(
  isOnline: () => boolean = () => navigator.onLine
): typeof globalThis.fetch {
  return async (input, init) => {
    const method = requestMethod(input, init);
    if (refusesOffline(method, isOnline())) throw new OfflineSaveError();
    try {
      return await globalThis.fetch(input, init);
    } catch (err) {
      if (refusesOffline(method, isOnline())) throw new OfflineSaveError();
      throw err;
    }
  };
}

/**
 * True when the server rejected the session, the only reason to sign out.
 * A request that never got an answer (offline, timeout) keeps the session
 * and the cached data.
 */
export function isSignedOutError(err: unknown): boolean {
  const status = (err as { status?: unknown } | null)?.status;
  return status === 401 || status === 403 || status === 404;
}

/**
 * The strip's words: "오프라인 · 저장 대기 3개" while edits wait, else
 * "오프라인 · 마지막 동기화 15:04" (no time when nothing was ever fetched).
 * Online with edits still waiting: "저장 대기 3개 반영 중".
 */
export function offlineLabel(lastSyncedAt: number | null, pending = 0, online = false): string {
  if (online) return `저장 대기 ${pending}개 반영 중`;
  if (pending > 0) return `오프라인 · 저장 대기 ${pending}개`;
  return lastSyncedAt
    ? `오프라인 · 마지막 동기화 ${format(new Date(lastSyncedAt), "HH:mm")}`
    : "오프라인";
}

/** The newest `dataUpdatedAt` among the cached queries, or null. */
export function lastSyncedAt(
  queries: ReadonlyArray<{ state: { dataUpdatedAt: number } }>
): number | null {
  let latest = 0;
  for (const q of queries) latest = Math.max(latest, q.state.dataUpdatedAt);
  return latest > 0 ? latest : null;
}
