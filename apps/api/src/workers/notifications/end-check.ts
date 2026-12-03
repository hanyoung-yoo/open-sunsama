/**
 * Task end check handler
 * Runs every minute; pushes "끝났나요?" for time blocks that just ended while
 * their linked task is still open. Blocks without a task are skipped, and so
 * are blocks whose timer is still running when overrun warnings are on.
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
import { buildEndReminder, minuteWindow } from "./utils.js";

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

      for (const block of endedBlocks) {
        // Still working: the overrun warning (block-check) speaks instead.
        if (block.timerStartedAt && overrunAlertsEnabled) continue;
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
