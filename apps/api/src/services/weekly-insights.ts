/**
 * Weekly metacognition numbers: completion rate per day, top reasons,
 * estimate accuracy over recent weeks and the tasks that keep rolling over.
 * Pure: the route fetches rows, this buckets them by the user's local days.
 */
import { formatInTimeZone } from 'date-fns-tz';
import { estimateErrorRatio, type TaskReasonKind } from '@open-sunsama/utils';
import { addDaysToDate } from '../lib/calendar-day-window.js';
import { ON_TIME_MINS, blockStartInstant, startedOnTime } from './block-start.js';

export const ACCURACY_WEEKS = 8;

/** Days between two YYYY-MM-DD dates (b - a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/** The Monday on or before `date` (YYYY-MM-DD). */
export function mondayOf(date: string): string {
  const dow = new Date(`${date}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  return addDaysToDate(date, -((dow + 6) % 7));
}

export function localDate(instant: Date, timezone: string): string {
  return formatInTimeZone(instant, timezone, 'yyyy-MM-dd');
}

export interface PlannedTaskRow {
  scheduledDate: string | null;
  completedAt: Date | null;
  wontDoAt: Date | null;
}
export interface ReasonRow {
  kind: TaskReasonKind;
  chips: string[];
}
export interface AccuracyRow {
  completedAt: Date | null;
  estimatedMins: number | null;
  actualMins: number | null;
}
export interface RolledTaskRow {
  id: string;
  title: string;
  rolloverCount: number;
  scheduledDate: string | null;
}

/** A confirmed block linked to a task, for the start rate. */
export interface StartBlockRow {
  date: string;
  startTime: string;
  endTime: string;
  startedAt: Date | null;
}

export interface StartDayStat {
  date: string;
  /** Confirmed blocks whose start (plus the on-time window) has passed. */
  total: number;
  /** Started within ±10 minutes of the planned start. */
  onTime: number;
  rate: number | null;
}

export interface StartRate {
  total: number;
  onTime: number;
  rate: number | null;
  days: StartDayStat[];
}

export interface DayStat {
  date: string;
  planned: number;
  completed: number;
  wontDo: number;
  /** completed / (planned - wontDo); null when nothing was planned. */
  rate: number | null;
}
export interface ChipCount {
  chip: string;
  count: number;
}
export interface AccuracyWeek {
  weekStart: string;
  /** Mean |actual - estimate| / estimate; null when no task had both. */
  meanError: number | null;
  samples: number;
}
export interface WeeklyInsights {
  weekStart: string;
  weekEnd: string;
  timezone: string;
  days: DayStat[];
  totals: { planned: number; completed: number; wontDo: number; rate: number | null };
  topReasons: Record<TaskReasonKind | 'all', ChipCount[]>;
  accuracy: AccuracyWeek[];
  mostRolled: RolledTaskRow[];
  startRate: StartRate;
}

const rate = (completed: number, planned: number) => (planned > 0 ? completed / planned : null);

export function topChips(reasons: ReasonRow[], limit = 3): ChipCount[] {
  const counts = new Map<string, number>();
  for (const r of reasons) for (const chip of r.chips) counts.set(chip, (counts.get(chip) ?? 0) + 1);
  return [...counts.entries()]
    .map(([chip, count]) => ({ chip, count }))
    .sort((a, b) => b.count - a.count || a.chip.localeCompare(b.chip))
    .slice(0, limit);
}

export function buildWeeklyInsights(input: {
  weekStart: string; // Monday
  timezone: string;
  planned: PlannedTaskRow[];
  reasons: ReasonRow[];
  completedForAccuracy: AccuracyRow[];
  mostRolled: RolledTaskRow[];
  /** Confirmed, task-linked blocks of the week. */
  blocks?: StartBlockRow[];
  /** Blocks are only judged once their on-time window has passed. */
  now?: Date;
}): WeeklyInsights {
  const { weekStart, timezone } = input;
  const days: DayStat[] = Array.from({ length: 7 }, (_, i) => ({
    date: addDaysToDate(weekStart, i), planned: 0, completed: 0, wontDo: 0, rate: null,
  }));
  for (const t of input.planned) {
    if (!t.scheduledDate) continue;
    const day = days[daysBetween(weekStart, t.scheduledDate)];
    if (!day) continue;
    day.planned++;
    if (t.wontDoAt) day.wontDo++;
    else if (t.completedAt) day.completed++;
  }
  // Won't-do tasks were dropped on purpose; they don't count against the rate.
  for (const d of days) d.rate = rate(d.completed, d.planned - d.wontDo);
  const sum = (k: 'planned' | 'completed' | 'wontDo') => days.reduce((n, d) => n + d[k], 0);
  const totals = { planned: sum('planned'), completed: sum('completed'), wontDo: sum('wontDo'), rate: null as number | null };
  totals.rate = rate(totals.completed, totals.planned - totals.wontDo);

  const byKind = (k: TaskReasonKind) => topChips(input.reasons.filter((r) => r.kind === k));
  const topReasons = {
    late: byKind('late'),
    incomplete: byKind('incomplete'),
    wont_do: byKind('wont_do'),
    all: topChips(input.reasons),
  };

  const firstWeek = addDaysToDate(weekStart, -7 * (ACCURACY_WEEKS - 1));
  const buckets = Array.from({ length: ACCURACY_WEEKS }, (_, i) => ({
    weekStart: addDaysToDate(firstWeek, 7 * i), total: 0, samples: 0,
  }));
  for (const t of input.completedForAccuracy) {
    if (!t.completedAt) continue;
    const ratio = estimateErrorRatio(t.estimatedMins, t.actualMins);
    if (ratio === null) continue;
    const idx = Math.floor(daysBetween(firstWeek, localDate(t.completedAt, timezone)) / 7);
    const b = buckets[idx];
    if (!b || idx < 0) continue;
    b.total += ratio;
    b.samples++;
  }
  const accuracy = buckets.map((b) => ({
    weekStart: b.weekStart,
    meanError: b.samples > 0 ? b.total / b.samples : null,
    samples: b.samples,
  }));

  return {
    weekStart,
    weekEnd: addDaysToDate(weekStart, 6),
    startRate: buildStartRate(weekStart, timezone, input.blocks ?? [], input.now ?? new Date()),
    timezone,
    days,
    totals,
    topReasons,
    accuracy,
    mostRolled: input.mostRolled,
  };
}

/**
 * Share of confirmed blocks started on time (±10 min), per day and for the
 * week. A block counts once its start plus ten minutes has passed, so
 * later blocks of the current week are not held against it.
 */
export function buildStartRate(
  weekStart: string,
  timezone: string,
  blocks: StartBlockRow[],
  now: Date
): StartRate {
  const days: StartDayStat[] = Array.from({ length: 7 }, (_, i) => ({
    date: addDaysToDate(weekStart, i), total: 0, onTime: 0, rate: null,
  }));
  const cutoff = now.getTime() - ON_TIME_MINS * 60_000;
  for (const b of blocks) {
    const day = days[daysBetween(weekStart, b.date)];
    if (!day) continue;
    if (blockStartInstant(b, timezone).getTime() > cutoff) continue;
    day.total++;
    if (startedOnTime(b, timezone)) day.onTime++;
  }
  for (const d of days) d.rate = rate(d.onTime, d.total);
  const total = days.reduce((n, d) => n + d.total, 0);
  const onTime = days.reduce((n, d) => n + d.onTime, 0);
  return { total, onTime, rate: rate(onTime, total), days };
}
