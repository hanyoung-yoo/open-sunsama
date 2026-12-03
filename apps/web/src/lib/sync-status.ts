/**
 * The calendar sync line shown on the calendar: how fresh the stalest
 * connected account is, and whether any account needs reconnecting.
 */
import { formatDistanceStrict } from "date-fns";
import { ko } from "date-fns/locale";
import type { CalendarAccount } from "@open-sunsama/types";

export interface SyncSummary {
  /** Accounts the refresh button syncs (connected and active). */
  syncable: CalendarAccount[];
  /** Oldest lastSyncedAt among them; null when one never synced. */
  oldest: Date | null;
  /** An account failed or was disconnected: it needs reconnecting. */
  needsReconnect: boolean;
  syncing: boolean;
}

export function summarizeSync(accounts: CalendarAccount[]): SyncSummary | null {
  if (accounts.length === 0) return null;
  const syncable = accounts.filter((a) => a.isActive);
  const needsReconnect = accounts.some((a) => !a.isActive || a.syncStatus === "error");
  let oldest: Date | null = null;
  let never = false;
  for (const a of syncable) {
    if (!a.lastSyncedAt) {
      never = true;
      continue;
    }
    const d = new Date(a.lastSyncedAt);
    if (!oldest || d < oldest) oldest = d;
  }
  return {
    syncable,
    oldest: never ? null : oldest,
    needsReconnect,
    syncing: syncable.some((a) => a.syncStatus === "syncing"),
  };
}

/** "방금 동기화", "3분 전 동기화", "동기화 전". */
export function syncLabel(oldest: Date | null, now: number): string {
  if (!oldest) return "동기화 전";
  if (now - oldest.getTime() < 60_000) return "방금 동기화";
  return `${formatDistanceStrict(oldest, now, { locale: ko, addSuffix: true, roundingMethod: "floor" })} 동기화`;
}
