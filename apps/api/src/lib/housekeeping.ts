/**
 * Backlog housekeeping: wake snoozed tasks and auto-archive stale ones.
 * Runs lazily when the web app loads, so it needs no background job.
 */
import { getDb, eq, and, lt, lte, isNull, isNotNull, tasks, sql } from "@open-sunsama/database";
import { users } from "@open-sunsama/database/schema";

export const DEFAULT_AUTO_ARCHIVE_DAYS = 30;

export interface HousekeepingResult {
  woken: number;
  archived: number;
}

/** `today` is the user's local date (YYYY-MM-DD), supplied by the client. */
export async function runHousekeeping(
  userId: string,
  today: string,
  now: Date = new Date()
): Promise<HousekeepingResult> {
  const db = getDb();

  // 1. Snoozed tasks whose date has come go back to today's column.
  const due = await db
    .select({ id: tasks.id })
    .from(tasks)
    .where(
      and(
        eq(tasks.userId, userId),
        isNotNull(tasks.snoozeUntil),
        lte(tasks.snoozeUntil, today),
        isNull(tasks.completedAt),
        isNull(tasks.archivedAt),
        isNull(tasks.wontDoAt)
      )
    );

  let woken = 0;
  if (due.length > 0) {
    const [maxRow] = await db
      .select({ max: sql<number>`coalesce(max(${tasks.position}), -1)::int` })
      .from(tasks)
      .where(and(eq(tasks.userId, userId), eq(tasks.scheduledDate, today)));
    let position = (maxRow?.max ?? -1) + 1;
    for (const row of due) {
      await db
        .update(tasks)
        .set({
          scheduledDate: today,
          snoozeUntil: null,
          position: position++,
          updatedAt: now,
        })
        .where(and(eq(tasks.id, row.id), eq(tasks.userId, userId)));
      woken += 1;
    }
  }

  // 2. Untouched, unscheduled, unfinished backlog tasks past the threshold.
  const [user] = await db
    .select({ preferences: users.preferences })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  const days = user?.preferences?.autoArchiveAfterDays ?? DEFAULT_AUTO_ARCHIVE_DAYS;
  const cutoff = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  const archivedRows = await db
    .update(tasks)
    .set({ archivedAt: now })
    .where(
      and(
        eq(tasks.userId, userId),
        isNull(tasks.scheduledDate),
        isNull(tasks.completedAt),
        isNull(tasks.archivedAt),
        isNull(tasks.wontDoAt),
        isNull(tasks.snoozeUntil),
        lt(tasks.updatedAt, cutoff)
      )
    )
    .returning({ id: tasks.id });

  return { woken, archived: archivedRows.length };
}
