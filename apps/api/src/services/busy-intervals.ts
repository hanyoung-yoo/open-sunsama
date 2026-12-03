/**
 * The busy parts of one local day: synced calendar events plus confirmed
 * time blocks. A planning agent reads this to find free slots before it
 * proposes draft blocks.
 */
import { formatInTimeZone } from 'date-fns-tz';
import type { LocalDayWindow } from '../lib/calendar-day-window.js';

export interface BusyEventInput {
  id: string;
  title: string;
  startTime: Date;
  endTime: Date;
  isAllDay: boolean;
  status: string | null;
  responseStatus: string | null;
}

export interface BusyBlockInput {
  id: string;
  title: string;
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  isDraft: boolean;
  externalEventId: string | null;
}

export interface BusyInterval {
  /** Minutes from local midnight, 0-1440. */
  startMin: number;
  endMin: number;
  start: string; // HH:MM ("24:00" for the end of the day)
  end: string;
  source: 'event' | 'block';
  id: string;
  title: string;
}

const toHHMM = (mins: number) =>
  `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;

const hhmmToMin = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};

function localMinutes(instant: Date, window: LocalDayWindow): number {
  if (instant <= window.start) return 0;
  if (instant >= window.end) return 24 * 60;
  return hhmmToMin(formatInTimeZone(instant, window.timezone, 'HH:mm'));
}

/**
 * Busy intervals for `window` (one local day), sorted by start. Skips
 * all-day, cancelled and declined events, draft blocks, and events that are
 * a block's own mirror (the block already counts).
 */
export function computeBusyIntervals(
  events: BusyEventInput[],
  blocks: BusyBlockInput[],
  window: LocalDayWindow
): BusyInterval[] {
  const out: BusyInterval[] = [];
  const mirrored = new Set(blocks.map((b) => b.externalEventId).filter(Boolean));

  for (const e of events) {
    if (e.isAllDay || e.status === 'cancelled' || e.responseStatus === 'declined') continue;
    if (mirrored.has(e.id)) continue;
    if (e.endTime <= window.start || e.startTime >= window.end) continue;
    const startMin = localMinutes(e.startTime, window);
    const endMin = localMinutes(e.endTime, window);
    if (endMin <= startMin) continue;
    out.push({ startMin, endMin, start: toHHMM(startMin), end: toHHMM(endMin), source: 'event', id: e.id, title: e.title });
  }

  for (const b of blocks) {
    if (b.isDraft) continue;
    const startMin = hhmmToMin(b.startTime);
    const endMin = hhmmToMin(b.endTime);
    if (endMin <= startMin) continue;
    out.push({ startMin, endMin, start: b.startTime, end: b.endTime, source: 'block', id: b.id, title: b.title });
  }

  return out.sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);
}

/** Overlapping or touching intervals joined, for a simple free/busy view. */
export function mergeBusy(intervals: BusyInterval[]): Array<{ start: string; end: string }> {
  const merged: Array<{ s: number; e: number }> = [];
  for (const i of [...intervals].sort((a, b) => a.startMin - b.startMin)) {
    const last = merged[merged.length - 1];
    if (last && i.startMin <= last.e) last.e = Math.max(last.e, i.endMin);
    else merged.push({ s: i.startMin, e: i.endMin });
  }
  return merged.map(({ s, e }) => ({ start: toHHMM(s), end: toHHMM(e) }));
}
