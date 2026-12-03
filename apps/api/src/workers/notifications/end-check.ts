/**
 * Task end check handler
 * Runs every minute; pushes "끝났나요?" for time blocks that just ended while
 * their linked task is still open. Blocks without a task are skipped. When
 * the overrun warning will speak for the block instead (timer still running,
 * overrun warnings on, a next plan to push back), "끝났나요?" stays quiet so
 * the user gets one end-of-block push, not two. If the timer stops before
 * that warning goes out, block-check asks "끝났나요?" instead with the same
 * key. In every other case, such as
 * a running timer with nothing planned next, "끝났나요?" goes out as before.
 */
import type PgBoss from "pg-boss";
import { getDb, eq, and, or, isNull } from "@open-sunsama/database";
import {
  users,
  tasks,
  timeBlocks,
  notificationPreferences,
} from "@open-sunsama/database/schema";
import { enqueuePush } from "./send-push.js";
import { buildEndReminder, localDate, minuteWindow } from "./utils.js";
import { dayIntervals, hhmmToMin } from "./block-check.js";
import { nextPlanAfter } from "../../services/block-alerts.js";
import { NEXT_PLAN_WITHIN_MINS, OVERRUN_AFTER_MINS } from "../../services/block-start.js";

export type TaskEndCheckPayload = Record<string, never>;

export async function processTaskEndCheck(
  _job: PgBoss.Job<TaskEndCheckPayload>
): Promise<void> {
  const db = getDb();
  const now = new Date();

  const recipients = await db
    .select({
      userId: users.id,
      timezone: users.timezone,
      overrunAlertsEnabled: notificationPreferences.overrunAlertsEnabled,
    })
    .from(users)
    .innerJoin(
      notificationPreferences,
      eq(notificationPreferences.userId, users.id)
    )
    .where(
      and(
        eq(notificationPreferences.pushNotificationsEnabled, true),
        eq(notificationPreferences.taskEndRemindersEnabled, true)
      )
    );

  let queued = 0;

  for (const { userId, timezone, overrunAlertsEnabled } of recipients) {
    try {
      const window = minuteWindow(now, timezone || "UTC", 0);

      const endedBlocks = await db
        .select({
          id: timeBlocks.id,
          taskId: tasks.id,
          taskTitle: tasks.title,
          date: timeBlocks.date,
          endTime: timeBlocks.endTime,
          timerStartedAt: tasks.timerStartedAt,
          overrunNotifiedAt: timeBlocks.overrunNotifiedAt,
        })
        .from(timeBlocks)
        .innerJoin(tasks, eq(tasks.id, timeBlocks.taskId))
        .where(
          and(
            eq(timeBlocks.userId, userId),
            eq(timeBlocks.isDraft, false),
            or(
              ...window.map((m) =>
                and(eq(timeBlocks.date, m.date), eq(timeBlocks.endTime, m.time))
              )
            ),
            isNull(tasks.completedAt),
            isNull(tasks.wontDoAt)
          )
        );

      const tz = timezone || "UTC";
      // block-check looks at today's blocks only: a block whose overrun
      // moment falls on the next local day never gets the warning.
      const overrunDay = localDate(new Date(now.getTime() + OVERRUN_AFTER_MINS * 60_000), tz);
      const intervalsByDate = new Map<string, Awaited<ReturnType<typeof dayIntervals>>>();
      const overrunWillSpeak = async (block: (typeof endedBlocks)[number]) => {
        if (!block.timerStartedAt || !overrunAlertsEnabled || block.overrunNotifiedAt) return false;
        if (block.date !== overrunDay) return false;
        let intervals = intervalsByDate.get(block.date);
        if (!intervals) {
          intervals = await dayIntervals(db, userId, block.date, tz);
          intervalsByDate.set(block.date, intervals);
        }
        return nextPlanAfter(block.id, hhmmToMin(block.endTime), intervals, NEXT_PLAN_WITHIN_MINS) !== null;
      };

      for (const block of endedBlocks) {
        // Still working into the next plan: the overrun warning speaks instead.
        if (await overrunWillSpeak(block)) continue;
        await enqueuePush(
          {
            userId,
            notification: buildEndReminder({
              blockId: block.id,
              taskId: block.taskId,
              title: block.taskTitle,
            }),
          },
          // endTime in the key: a block moved later the same day alerts again.
          `push-end-${block.id}-${block.date}-${block.endTime}`
        );
        queued++;
      }
    } catch (error) {
      console.error(`[Task End Check] Error processing user ${userId}:`, error);
    }
  }

  if (queued > 0) {
    console.log(`[Task End Check] Queued ${queued} end-of-block pushes`);
  }
}
