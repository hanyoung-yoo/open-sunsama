/**
 * Metacognition loop types: won't-do reasons, weekly insights and the
 * draft-plan helpers for planning agents.
 * @module @open-sunsama/types/metacognition
 */

export type TaskReasonKind = "late" | "incomplete" | "wont_do";

export interface TaskReason {
  id: string;
  userId: string;
  taskId: string;
  kind: TaskReasonKind;
  /** Chips without the leading "#". */
  chips: string[];
  note: string | null;
  createdAt: string;
  /** Present on /insights/reasons. */
  taskTitle?: string;
}

export interface ReasonInput {
  chips?: string[];
  note?: string | null;
}

export interface InsightsDayStat {
  date: string;
  planned: number;
  completed: number;
  wontDo: number;
  rate: number | null;
}

export interface ChipCount {
  chip: string;
  count: number;
}

export interface WeeklyInsights {
  weekStart: string;
  weekEnd: string;
  timezone: string;
  days: InsightsDayStat[];
  totals: { planned: number; completed: number; wontDo: number; rate: number | null };
  topReasons: Record<TaskReasonKind | "all", ChipCount[]>;
  accuracy: Array<{ weekStart: string; meanError: number | null; samples: number }>;
  mostRolled: Array<{ id: string; title: string; rolloverCount: number; scheduledDate: string | null }>;
  /** Confirmed blocks started within ±10 minutes of their planned start. */
  startRate?: StartRate;
}

export interface StartRate {
  total: number;
  onTime: number;
  rate: number | null;
  days: Array<{ date: string; total: number; onTime: number; rate: number | null }>;
}

/** A time block row as the API returns it (date + HH:MM strings). */
export interface RawTimeBlockRow {
  id: string;
  userId: string;
  taskId: string | null;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  calendarId: string | null;
  externalEventId: string | null;
  isDraft: boolean;
  /** Draft only: the confirmed block this re-plan proposal replaces. */
  replacesBlockId?: string | null;
  /** On confirm responses: the block this one replaced (now deleted). */
  replacedBlockId?: string | null;
}

export interface BusyInterval {
  startMin: number;
  endMin: number;
  start: string;
  end: string;
  source: "event" | "block";
  id: string;
  title: string;
}

export interface BusyDay {
  date: string;
  timezone: string;
  intervals: BusyInterval[];
  merged: Array<{ start: string; end: string }>;
}
