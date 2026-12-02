/**
 * Types for the Sunsama-parity features: channels, backlog folders, weekly
 * objectives, daily/weekly rituals and focus sessions.
 * @module @open-sunsama/types/parity
 */

/** Backlog time horizon groups. */
export type TimeHorizon =
  | "none"
  | "this_week"
  | "next_week"
  | "this_month"
  | "next_month"
  | "someday";

/** A user-defined group for tasks (Sunsama "stream"). */
export interface Channel {
  id: string;
  userId: string;
  name: string;
  /** Hex color, e.g. "#6366F1" */
  color: string;
  /** Optional group name for clustering channels */
  category: string | null;
  position: number;
  archived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateChannelInput {
  name: string;
  color?: string;
  category?: string | null;
}

export interface UpdateChannelInput {
  name?: string;
  color?: string;
  category?: string | null;
  archived?: boolean;
}

export interface BacklogFolder {
  id: string;
  userId: string;
  name: string;
  position: number;
  createdAt: Date;
  updatedAt: Date;
}

/** A weekly objective. `periodStart` is the week's first day (YYYY-MM-DD). */
export interface Objective {
  id: string;
  userId: string;
  text: string;
  periodStart: string;
  periodInterval: "week";
  timeEstimateMins: number | null;
  completedAt: Date | null;
  position: number;
  channelId: string | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateObjectiveInput {
  text: string;
  periodStart: string;
  timeEstimateMins?: number | null;
  channelId?: string | null;
  notes?: string | null;
}

export interface UpdateObjectiveInput {
  text?: string;
  periodStart?: string;
  timeEstimateMins?: number | null;
  channelId?: string | null;
  notes?: string | null;
  /** ISO datetime, or null to mark incomplete */
  completedAt?: string | null;
}

export interface DailyWrapHighlight {
  taskId?: string;
  title: string;
  note?: string;
}

/** Daily shutdown record. */
export interface DailyWrap {
  id: string;
  userId: string;
  date: string;
  notes: string | null;
  emoji: string | null;
  highlights: DailyWrapHighlight[];
  plannedMins: number;
  actualMins: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface SaveDailyWrapInput {
  notes?: string | null;
  emoji?: string | null;
  highlights?: DailyWrapHighlight[];
  plannedMins?: number;
  actualMins?: number;
}

/** Daily plan write-up from the planning ritual. */
export interface DailyPlan {
  id: string;
  userId: string;
  date: string;
  text: string | null;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface SaveDailyPlanInput {
  text?: string | null;
  /** true marks the planning ritual finished, false reopens it */
  completed?: boolean;
}

export interface WeeklyReview {
  id: string;
  userId: string;
  weekStart: string;
  planNotes: string | null;
  reviewNotes: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface SaveWeeklyReviewInput {
  planNotes?: string | null;
  reviewNotes?: string | null;
}

export type FocusSessionKind = "focus" | "break";
export type FocusSessionStatus = "running" | "completed" | "cancelled";

export interface FocusSession {
  id: string;
  userId: string;
  taskId: string | null;
  kind: FocusSessionKind;
  startedAt: Date;
  endedAt: Date | null;
  targetMins: number;
  status: FocusSessionStatus;
  createdAt: Date;
}

export interface StartFocusSessionInput {
  taskId?: string | null;
  kind: FocusSessionKind;
  targetMins: number;
  startedAt?: string;
}

/** Date-range query shared by the daily ritual list endpoints. */
export interface DateRangeQuery {
  from?: string;
  to?: string;
  limit?: number;
}
