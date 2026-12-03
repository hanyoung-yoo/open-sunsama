/**
 * Stale task digest
 * Runs every minute; at 09:00 in each user's timezone sends one push
 * summarizing neglected tasks:
 *  - backlog tasks (no date) not edited for 7+ days
 *  - incomplete tasks rolled over 3+ times
 * Nothing is sent when there is nothing to clean up.
 */
import type PgBoss from "pg-boss";
import { subDays } from "date-fns";
import { getDb, eq, and, or, isNull, lte, gte, sql } from "@open-sunsama/database";
import {
  users,
  tasks,
  notificationPreferences,
} from "@open-sunsama/database/schema";
import { enqueuePush } from "./send-push.js";
import {
  buildStaleDigest,
  isMorningDigestTime,
  localDate,
  STALE_BACKLOG_DAYS,
  STALE_ROLLOVER_COUNT,
} from "./utils.js";

export type StaleTaskCheckPayload = Record<string, never>;

export async function processStaleTaskCheck(
  _job: PgBoss.Job<StaleTaskCheckPayload>
): Promise<void> {
  const db = getDb();
  const now = new Date();

  const recipients = await db
    .select({ userId: users.id, timezone: users.timezone })
    .from(users)
    .innerJoin(
      notificationPreferences,
      eq(notificationPreferences.userId, users.id)
    )
    .where(
      and(
        eq(notificationPreferences.pushNotificationsEnabled, true),
        eq(notificationPreferences.staleTaskAlertsEnabled, true)
      )
    );

  const cutoff = subDays(now, STALE_BACKLOG_DAYS);
  let queued = 0;

  for (const { userId, timezone } of recipients) {
    const tz = timezone || "UTC";
    if (!isMorningDigestTime(now, tz)) continue;

    try {
      const today = localDate(now, tz);

      // Recurring instances pile up in the backlog by design, so they only
      // count toward the rollover rule, not the idle-backlog rule.
      const isStaleBacklog = and(
        isNull(tasks.scheduledDate),
        isNull(tasks.seriesId),
        lte(tasks.updatedAt, cutoff),
        or(isNull(tasks.snoozeUntil), lte(tasks.snoozeUntil, today))
      );
      const isRolled = gte(tasks.rolloverCount, STALE_ROLLOVER_COUNT);

      const [counts] = await db
        .select({
          total: sql<number>`count(*)::int`,
          backlog: sql<number>`(count(*) filter (where ${isStaleBacklog}))::int`,
          rolled: sql<number>`(count(*) filter (where ${isRolled}))::int`,
        })
        .from(tasks)
        .where(
          and(
            eq(tasks.userId, userId),
            isNull(tasks.completedAt),
            isNull(tasks.archivedAt),
            isNull(tasks.wontDoAt),
            or(isStaleBacklog, isRolled)
          )
        );

      if (!counts || counts.total === 0) continue;

      await enqueuePush(
        { userId, notification: buildStaleDigest(counts) },
        `push-stale-${userId}-${today}`
      );
      queued++;
    } catch (error) {
      console.error(`[Stale Task Check] Error processing user ${userId}:`, error);
    }
  }

  if (queued > 0) {
    console.log(`[Stale Task Check] Queued ${queued} digests`);
  }
}
