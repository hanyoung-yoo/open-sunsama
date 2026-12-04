/**
 * Which time-sense pushes a block needs right now: the start nudge, the
 * five-minute transition warning and the overrun warning. Pure: the worker
 * loads rows, this decides, the worker sends and marks each one sent.
 */
import {
  NUDGE_AFTER_MINS,
  OVERRUN_AFTER_MINS,
  TRANSITION_BEFORE_MINS,
  blockEndInstant,
  blockStartInstant,
  type BlockTimes,
} from './block-start.js';

/** A nudge or warning this late is no longer useful (missed ticks, downtime). */
const STALE_AFTER_MINS = 15;

export interface AlertBlockRow extends BlockTimes {
  id: string;
  startedAt: Date | null;
  startNudgedAt: Date | null;
  transitionNotifiedAt: Date | null;
  overrunNotifiedAt: Date | null;
  taskId: string;
  taskTitle: string;
  firstStep: string | null;
  completedAt: Date | null;
  wontDoAt: Date | null;
  timerStartedAt: Date | null;
}

export interface AlertPrefs {
  startNudgesEnabled: boolean;
  transitionAlertsEnabled: boolean;
  overrunAlertsEnabled: boolean;
  /** "끝났나요?" on; the end-fallback stands in for it. */
  taskEndRemindersEnabled: boolean;
}

export type BlockAlert =
  | { kind: 'backfill-start'; block: AlertBlockRow; startedAt: Date }
  | { kind: 'start-nudge'; block: AlertBlockRow }
  | { kind: 'transition'; block: AlertBlockRow }
  | { kind: 'overrun-candidate'; block: AlertBlockRow }
  /**
   * The timer stopped between the end and the overrun check. The end check
   * may have held back "끝났나요?" for the overrun warning, which now won't
   * go out; the worker confirms that and asks "끝났나요?" instead.
   */
  | { kind: 'end-fallback'; block: AlertBlockRow };

const MIN = 60_000;

export function planBlockAlerts(
  blocks: AlertBlockRow[],
  now: Date,
  timezone: string,
  prefs: AlertPrefs
): BlockAlert[] {
  const out: BlockAlert[] = [];
  const t = now.getTime();
  for (const block of blocks) {
    if (block.completedAt || block.wontDoAt) continue;
    const start = blockStartInstant(block, timezone).getTime();
    const end = blockEndInstant(block, timezone).getTime();
    if (end <= start) continue;
    const running = !!block.timerStartedAt;

    // A timer already running when the block began never hit the start hook.
    if (!block.startedAt && running && t >= start && t < end) {
      const startedAt = new Date(Math.max(block.timerStartedAt!.getTime(), start));
      out.push({ kind: 'backfill-start', block, startedAt });
    }

    const nudgeAt = start + NUDGE_AFTER_MINS * MIN;
    if (
      prefs.startNudgesEnabled &&
      !block.startedAt &&
      !block.startNudgedAt &&
      !running &&
      t >= nudgeAt &&
      t < Math.min(end, nudgeAt + STALE_AFTER_MINS * MIN)
    ) {
      out.push({ kind: 'start-nudge', block });
    }

    const transitionAt = end - TRANSITION_BEFORE_MINS * MIN;
    if (
      prefs.transitionAlertsEnabled &&
      running &&
      !block.transitionNotifiedAt &&
      transitionAt > start &&
      t >= transitionAt &&
      t < end
    ) {
      out.push({ kind: 'transition', block });
    }

    const overrunAt = end + OVERRUN_AFTER_MINS * MIN;
    if (
      prefs.overrunAlertsEnabled &&
      running &&
      !block.overrunNotifiedAt &&
      t >= overrunAt &&
      t < overrunAt + STALE_AFTER_MINS * MIN
    ) {
      out.push({ kind: 'overrun-candidate', block });
    }
    if (
      prefs.overrunAlertsEnabled &&
      prefs.taskEndRemindersEnabled &&
      !running &&
      block.startedAt &&
      !block.overrunNotifiedAt &&
      t >= overrunAt &&
      t < overrunAt + STALE_AFTER_MINS * MIN
    ) {
      out.push({ kind: 'end-fallback', block });
    }
  }
  return out;
}

export interface PlanInterval {
  id: string;
  title: string;
  startMin: number;
  endMin: number;
}

/**
 * The next plan a running block pushes back: the first busy interval (not
 * the block itself) starting at or after its end, within `withinMins`.
 */
export function nextPlanAfter(
  blockId: string,
  blockEndMin: number,
  intervals: PlanInterval[],
  withinMins: number
): PlanInterval | null {
  return (
    intervals
      .filter((i) => i.id !== blockId && i.startMin >= blockEndMin && i.startMin <= blockEndMin + withinMins)
      .sort((a, b) => a.startMin - b.startMin)[0] ?? null
  );
}

export type SlipReason = 'ended_incomplete' | 'not_started' | 'overrunning';

/**
 * Why a confirmed block of today needs re-planning, for planning agents:
 * - ended_incomplete: it ended and its task is still open;
 * - not_started: start + 5 min passed (the nudge point) and it never started;
 * - overrunning: it ended and the task's timer still runs.
 * Empty when the block is fine (or finished).
 */
export function slipReasons(
  block: BlockTimes & {
    startedAt: Date | null;
    completedAt: Date | null;
    wontDoAt: Date | null;
    timerStartedAt: Date | null;
  },
  now: Date,
  timezone: string
): SlipReason[] {
  if (block.completedAt || block.wontDoAt) return [];
  const t = now.getTime();
  const start = blockStartInstant(block, timezone).getTime();
  const end = blockEndInstant(block, timezone).getTime();
  const reasons: SlipReason[] = [];
  if (t >= end) reasons.push('ended_incomplete');
  if (!block.startedAt && !block.timerStartedAt && t >= start + NUDGE_AFTER_MINS * MIN) {
    reasons.push('not_started');
  }
  if (t >= end && block.timerStartedAt) reasons.push('overrunning');
  return reasons;
}
