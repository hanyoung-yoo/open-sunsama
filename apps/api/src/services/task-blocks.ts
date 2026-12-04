/**
 * Keeps a task's time blocks on the task's day.
 */
import type { TimerDb } from "../lib/timer-service.js";
import type { SQL } from 'drizzle-orm';
import { getDb, and, eq, or, sql, timeBlocks } from '@open-sunsama/database';

/**
 * The delete condition for confirmed blocks matching `target` plus the
 * drafts that would replace them. A draft left behind would fail every later
 * confirm of its day, so it goes in the same statement as its original.
 */
export function withReplacementDrafts(userId: string, target: SQL) {
  return or(
    target,
    and(
      eq(timeBlocks.userId, userId),
      eq(timeBlocks.isDraft, true),
      sql`${timeBlocks.replacesBlockId} in (select ${timeBlocks.id} from ${timeBlocks} where ${target})`
    )
  )!;
}

export interface TaskDayChange {
  taskId: string;
  /** The day the task was on before the change; null for the backlog. */
  from: string | null;
}

/**
 * When a task moves to another day, its blocks on the old day move with it
 * and keep their times. When it goes back to the backlog, those blocks come
 * off the calendar, with the drafts that would replace them. Blocks on other
 * days are left alone. Returns how many blocks changed.
 */
export async function moveBlocksWithTasks(
  userId: string,
  changes: TaskDayChange[],
  to: string | null,
  db: TimerDb = getDb()
): Promise<number> {
  let changed = 0;
  for (const { taskId, from } of changes) {
    if (!from || from === to) continue;
    const onOldDay = and(
      eq(timeBlocks.userId, userId),
      eq(timeBlocks.taskId, taskId),
      eq(timeBlocks.date, from)
    );
    const rows = to
      ? await db
          .update(timeBlocks)
          .set({
            date: to,
            // A new day is a new plan: start and alert markers start over.
            startedAt: null,
            startNudgedAt: null,
            transitionNotifiedAt: null,
            overrunNotifiedAt: null,
            updatedAt: new Date(),
          })
          .where(onOldDay)
          .returning({ id: timeBlocks.id })
      : await db
          .delete(timeBlocks)
          .where(withReplacementDrafts(userId, onOldDay!))
          .returning({ id: timeBlocks.id });
    changed += rows.length;
  }
  return changed;
}
