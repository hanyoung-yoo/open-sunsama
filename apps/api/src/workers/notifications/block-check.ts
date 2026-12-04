/**
 * Block check: runs every minute for users with push on. For today's
 * confirmed blocks linked to an open task it sends, once per block:
 * - the start nudge (5 min after start, timer still off),
 * - the transition alert (5 min before end, timer running),
 * - the overrun warning (2 min after end, timer still running, next plan
 *   pushed back),
 * - or, when the timer stopped in those 2 minutes, the "끝났나요?" the end
 *   check held back for that warning.
 * Each push is claimed by setting its *_notified_at column first, so two
 * workers or a retry never send it twice.
 */
import type PgBoss from "pg-boss";
import {
  getDb, eq, and, or, inArray, isNull, lte, gte,
  users, tasks, timeBlocks, calendars, calendarEvents, notificationPreferences, workSessions,
} from "@open-sunsama/database";
import { enqueuePush } from "./send-push.js";
import { buildEndReminder, buildOverrunAlert, buildStartNudge, buildTransitionAlert, localDate } from "./utils.js";
import { planBlockAlerts, nextPlanAfter, type AlertBlockRow } from "../../services/block-alerts.js";
import { NEXT_PLAN_WITHIN_MINS, blockEndInstant } from "../../services/block-start.js";
import { computeBusyIntervals } from "../../services/busy-intervals.js";
import { localDayWindow } from "../../lib/calendar-day-window.js";

export type BlockCheckPayload = Record<string, never>;

export const hhmmToMin = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};

type Db = ReturnType<typeof getDb>;
type Column =
  | typeof timeBlocks.startNudgedAt
  | typeof timeBlocks.transitionNotifiedAt
  | typeof timeBlocks.overrunNotifiedAt;

/** Marks a push as sent; false when another run already claimed it. */
async function claim(db: Db, blockId: string, column: Column, key: "startNudgedAt" | "transitionNotifiedAt" | "overrunNotifiedAt", now: Date) {
  const rows = await db
    .update(timeBlocks)
    .set({ [key]: now })
    .where(and(eq(timeBlocks.id, blockId), isNull(column)))
    .returning({ id: timeBlocks.id });
  return rows.length > 0;
}

/** Calendar events and confirmed blocks of a local day, as busy intervals. */
export async function dayIntervals(db: Db, userId: string, date: string, timezone: string) {
  const window = localDayWindow(date, date, timezone);
  const enabled = await db
    .select({ id: calendars.id })
    .from(calendars)
    .where(and(eq(calendars.userId, userId), eq(calendars.isEnabled, true)));
  const events = enabled.length === 0 ? [] : await db
    .select({
      id: calendarEvents.id, title: calendarEvents.title, startTime: calendarEvents.startTime,
      endTime: calendarEvents.endTime, isAllDay: calendarEvents.isAllDay, status: calendarEvents.status,
      responseStatus: calendarEvents.responseStatus,
    })
    .from(calendarEvents)
    .where(and(
      eq(calendarEvents.userId, userId),
      inArray(calendarEvents.calendarId, enabled.map((e) => e.id)),
      lte(calendarEvents.startTime, window.end),
      gte(calendarEvents.endTime, window.start),
    ));
  const blocks = await db
    .select({
      id: timeBlocks.id, title: timeBlocks.title, startTime: timeBlocks.startTime, endTime: timeBlocks.endTime,
      isDraft: timeBlocks.isDraft, externalEventId: timeBlocks.externalEventId,
    })
    .from(timeBlocks)
    .where(and(eq(timeBlocks.userId, userId), eq(timeBlocks.date, date)));
  return computeBusyIntervals(events, blocks, window);
}

export async function processBlockCheck(_job: PgBoss.Job<BlockCheckPayload>): Promise<void> {
  const db = getDb();
  const now = new Date();

  const recipients = await db
    .select({
      userId: users.id,
      timezone: users.timezone,
      startNudgesEnabled: notificationPreferences.startNudgesEnabled,
      transitionAlertsEnabled: notificationPreferences.transitionAlertsEnabled,
      overrunAlertsEnabled: notificationPreferences.overrunAlertsEnabled,
      taskEndRemindersEnabled: notificationPreferences.taskEndRemindersEnabled,
    })
    .from(users)
    .innerJoin(notificationPreferences, eq(notificationPreferences.userId, users.id))
    .where(and(
      eq(notificationPreferences.pushNotificationsEnabled, true),
      or(
        eq(notificationPreferences.startNudgesEnabled, true),
        eq(notificationPreferences.transitionAlertsEnabled, true),
        eq(notificationPreferences.overrunAlertsEnabled, true),
      ),
    ));

  let queued = 0;
  for (const prefs of recipients) {
    const { userId } = prefs;
    const timezone = prefs.timezone || "UTC";
    try {
      const today = localDate(now, timezone);
      const blocks: AlertBlockRow[] = await db
        .select({
          id: timeBlocks.id,
          date: timeBlocks.date,
          startTime: timeBlocks.startTime,
          endTime: timeBlocks.endTime,
          startedAt: timeBlocks.startedAt,
          startNudgedAt: timeBlocks.startNudgedAt,
          transitionNotifiedAt: timeBlocks.transitionNotifiedAt,
          overrunNotifiedAt: timeBlocks.overrunNotifiedAt,
          taskId: tasks.id,
          taskTitle: tasks.title,
          firstStep: tasks.firstStep,
          completedAt: tasks.completedAt,
          wontDoAt: tasks.wontDoAt,
          timerStartedAt: tasks.timerStartedAt,
        })
        .from(timeBlocks)
        .innerJoin(tasks, eq(tasks.id, timeBlocks.taskId))
        .where(and(
          eq(timeBlocks.userId, userId),
          eq(timeBlocks.isDraft, false),
          eq(timeBlocks.date, today),
          isNull(tasks.completedAt),
          isNull(tasks.wontDoAt),
        ));
      if (blocks.length === 0) continue;

      const alerts = planBlockAlerts(blocks, now, timezone, prefs);
      let intervals: Awaited<ReturnType<typeof dayIntervals>> | null = null;

      for (const alert of alerts) {
        const { block } = alert;
        if (alert.kind === "backfill-start") {
          await db
            .update(timeBlocks)
            .set({ startedAt: alert.startedAt })
            .where(and(eq(timeBlocks.id, block.id), isNull(timeBlocks.startedAt)));
          continue;
        }
        if (alert.kind === "start-nudge") {
          if (!(await claim(db, block.id, timeBlocks.startNudgedAt, "startNudgedAt", now))) continue;
          await enqueuePush(
            {
              userId,
              notification: buildStartNudge({
                blockId: block.id, taskId: block.taskId, title: block.taskTitle, firstStep: block.firstStep,
              }),
            },
            `push-nudge-${block.id}-${block.date}-${block.startTime}`
          );
          queued++;
          continue;
        }
        if (alert.kind === "transition") {
          if (!(await claim(db, block.id, timeBlocks.transitionNotifiedAt, "transitionNotifiedAt", now))) continue;
          await enqueuePush(
            { userId, notification: buildTransitionAlert({ blockId: block.id, taskId: block.taskId, title: block.taskTitle }) },
            `push-transition-${block.id}-${block.date}-${block.endTime}`
          );
          queued++;
          continue;
        }
        // Overrun: only when something planned next is being pushed back.
        // The end check held back "끝났나요?" in exactly that case too.
        intervals ??= await dayIntervals(db, userId, today, timezone);
        const next = nextPlanAfter(block.id, hhmmToMin(block.endTime), intervals, NEXT_PLAN_WITHIN_MINS);
        if (!next) continue;
        if (alert.kind === "end-fallback") {
          // Held back only if the timer was still running at the end.
          const end = blockEndInstant(block, timezone);
          const [ranPastEnd] = await db
            .select({ id: workSessions.id })
            .from(workSessions)
            .where(and(
              eq(workSessions.taskId, block.taskId),
              lte(workSessions.startedAt, end),
              gte(workSessions.endedAt, end),
            ))
            .limit(1);
          if (!ranPastEnd) continue;
          // The overrun slot is spent: this block gets one end-of-block push.
          if (!(await claim(db, block.id, timeBlocks.overrunNotifiedAt, "overrunNotifiedAt", now))) continue;
          await enqueuePush(
            { userId, notification: buildEndReminder({ blockId: block.id, taskId: block.taskId, title: block.taskTitle }) },
            // Same key as the end check, so it never goes out twice.
            `push-end-${block.id}-${block.date}-${block.endTime}`
          );
          queued++;
          continue;
        }
        if (!(await claim(db, block.id, timeBlocks.overrunNotifiedAt, "overrunNotifiedAt", now))) continue;
        await enqueuePush(
          {
            userId,
            notification: buildOverrunAlert({
              blockId: block.id, taskId: block.taskId, title: block.taskTitle, nextTitle: next.title,
            }),
          },
          `push-overrun-${block.id}-${block.date}-${block.endTime}`
        );
        queued++;
      }
    } catch (error) {
      console.error(`[Block Check] Error processing user ${userId}:`, error);
    }
  }

  if (queued > 0) console.log(`[Block Check] Queued ${queued} pushes`);
}
