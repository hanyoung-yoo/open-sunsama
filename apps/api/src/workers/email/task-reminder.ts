/**
 * Task reminder check handler
 * Runs every minute to find time blocks starting soon and queue reminders:
 * a web push for users who enabled push, an email for users who enabled email.
 */
import type PgBoss from "pg-boss";
import { getDb, eq, and, or, isNull } from "@open-sunsama/database";
import {
  users,
  tasks,
  timeBlocks,
  notificationPreferences,
} from "@open-sunsama/database/schema";
import { getPgBoss, JOBS } from "../../lib/pgboss.js";
import { enqueuePush } from "../notifications/send-push.js";
import { buildStartReminder, minuteWindow } from "../notifications/utils.js";

// Payload types
export type TaskReminderCheckPayload = Record<string, never>;

export interface SendTaskReminderPayload {
  timeBlockId: string;
  userId: string;
}

/** Email jobs only run when the email workers (and their queue) exist. */
function emailQueueAvailable(): boolean {
  return process.env.EMAIL_WORKERS_ENABLED !== "false";
}

/**
 * Main job handler that checks for upcoming time blocks and queues reminders.
 * A block is reminded `reminderTiming` minutes before it starts, unless its
 * task is already completed.
 */
export async function processTaskReminderCheck(
  _job: PgBoss.Job<TaskReminderCheckPayload>
): Promise<void> {
  const db = getDb();
  const now = new Date();

  const usersWithReminders = await db
    .select({
      userId: users.id,
      timezone: users.timezone,
      reminderTiming: notificationPreferences.reminderTiming,
      emailEnabled: notificationPreferences.emailNotificationsEnabled,
      pushEnabled: notificationPreferences.pushNotificationsEnabled,
    })
    .from(users)
    .innerJoin(
      notificationPreferences,
      eq(notificationPreferences.userId, users.id)
    )
    .where(
      and(
        eq(notificationPreferences.taskRemindersEnabled, true),
        or(
          eq(notificationPreferences.emailNotificationsEnabled, true),
          eq(notificationPreferences.pushNotificationsEnabled, true)
        )
      )
    );

  if (usersWithReminders.length === 0) {
    return;
  }

  let remindersQueued = 0;

  for (const user of usersWithReminders) {
    const { userId, reminderTiming, pushEnabled } = user;
    const emailEnabled = user.emailEnabled && emailQueueAvailable();
    if (!pushEnabled && !emailEnabled) continue;

    try {
      const window = minuteWindow(now, user.timezone || "UTC", reminderTiming);

      const upcomingBlocks = await db
        .select({
          id: timeBlocks.id,
          taskId: timeBlocks.taskId,
          title: timeBlocks.title,
          taskTitle: tasks.title,
          firstStep: tasks.firstStep,
          date: timeBlocks.date,
          startTime: timeBlocks.startTime,
          endTime: timeBlocks.endTime,
        })
        .from(timeBlocks)
        .leftJoin(tasks, eq(tasks.id, timeBlocks.taskId))
        .where(
          and(
            eq(timeBlocks.userId, userId),
            // Drafts are proposals, not plans: no reminders until confirmed.
            eq(timeBlocks.isDraft, false),
            or(
              ...window.map((m) =>
                and(eq(timeBlocks.date, m.date), eq(timeBlocks.startTime, m.time))
              )
            ),
            // Finished work needs no reminder; blocks without a task still do.
            or(
              isNull(timeBlocks.taskId),
              and(isNull(tasks.completedAt), isNull(tasks.wontDoAt))
            )
          )
        );

      for (const block of upcomingBlocks) {
        // Singleton keys include the date in case the same block is rescheduled
        // and are kept for 24h so each block is reminded once per day.
        if (emailEnabled) {
          const boss = await getPgBoss();
          await boss.send(
            JOBS.SEND_TASK_REMINDER,
            { timeBlockId: block.id, userId } as SendTaskReminderPayload,
            {
              singletonKey: `task-reminder-${block.id}-${block.date}`,
              singletonSeconds: 86400,
              retryLimit: 3,
            }
          );
          remindersQueued++;
        }

        if (pushEnabled) {
          await enqueuePush(
            {
              userId,
              notification: buildStartReminder({
                blockId: block.id,
                taskId: block.taskId,
                title: block.taskTitle ?? block.title,
                startTime: block.startTime,
                endTime: block.endTime,
                reminderTiming,
                firstStep: block.firstStep,
              }),
            },
            `push-start-${block.id}-${block.date}`
          );
          remindersQueued++;
        }
      }
    } catch (error) {
      console.error(`[Task Reminder] Error processing user ${userId}:`, error);
      // Continue with other users
    }
  }

  if (remindersQueued > 0) {
    console.log(`[Task Reminder Check] Queued ${remindersQueued} reminders`);
  }
}
