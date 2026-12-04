/**
 * Time block routes for Open Sunsama API
 * Handles CRUD operations for time blocks
 */
import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { getDb, eq, and, asc, inArray, gte, lte, timeBlocks, tasks, users, calendars, calendarEvents, sql } from '@open-sunsama/database';
import { ConflictError, NotFoundError, ValidationError, uuidSchema } from '@open-sunsama/utils';
import { auth, requireScopes, type AuthVariables } from '../middleware/auth.js';
import { blocksToCascade, calculateCascadeShifts } from '../services/time-block-cascade.js';
import {
  createTimeBlockSchema, updateTimeBlockSchema, timeBlockFilterSchema, calculateDuration,
  quickScheduleSchema, calculateEndTime, cascadeResizeSchema, autoScheduleSchema,
  timeToMinutes, minutesToTime, dayQuerySchema,
} from '../validation/time-blocks.js';
import { localDayWindow } from '../lib/calendar-day-window.js';
import { computeBusyIntervals, mergeBusy } from '../services/busy-intervals.js';
import { retimeResetFields } from '../services/block-start.js';
import { slipReasons } from '../services/block-alerts.js';
import { withReplacementDrafts } from '../services/task-blocks.js';

// Default working hours for auto-scheduling (used when user has no preference)
const DEFAULT_WORK_START_HOUR = 9;  // 9:00 AM
const DEFAULT_WORK_END_HOUR = 18;   // 6:00 PM

/**
 * Find the next available time slot, preferring working hours.
 * If no slot is available within working hours, schedules after the last block
 * or after work end (whichever is later). Never returns null.
 * @param existingBlocks - Existing time blocks for the date, sorted by startTime
 * @param durationMins - Duration needed for the new block
 * @param _date - The date to schedule on (YYYY-MM-DD format)
 * @param earliestStartMinutes - Optional earliest start time in minutes from midnight
 * @param workStartHour - Work day start hour (0-23)
 * @param workEndHour - Work day end hour (0-23)
 * @returns The available slot (always returns a valid slot)
 */
function findNextAvailableSlot(
  existingBlocks: Array<{ startTime: string; endTime: string }>,
  durationMins: number,
  _date: string,
  earliestStartMinutes?: number,
  workStartHour: number = DEFAULT_WORK_START_HOUR,
  workEndHour: number = DEFAULT_WORK_END_HOUR,
): { startTime: string; endTime: string } {
  const workStartMinutes = workStartHour * 60;
  const workEndMinutes = workEndHour * 60;

  // Use the later of work start or the earliest requested start time
  // Round up to next 15-minute interval for clean scheduling
  let effectiveStart = workStartMinutes;
  if (earliestStartMinutes !== undefined) {
    const roundedMinutes = Math.ceil(earliestStartMinutes / 15) * 15;
    effectiveStart = Math.max(workStartMinutes, roundedMinutes);
  }

  // If no existing blocks, start at effective start time
  if (existingBlocks.length === 0) {
    return {
      startTime: minutesToTime(effectiveStart),
      endTime: minutesToTime(effectiveStart + durationMins),
    };
  }

  // Try to find a gap within working hours first
  let currentStart = effectiveStart;

  for (const block of existingBlocks) {
    const blockStartMinutes = timeToMinutes(block.startTime);
    const blockEndMinutes = timeToMinutes(block.endTime);

    // Skip blocks that end before our effective start
    if (blockEndMinutes <= effectiveStart) continue;

    // Check if there's a gap before this block
    if (blockStartMinutes > currentStart) {
      const gapSize = blockStartMinutes - currentStart;
      if (gapSize >= durationMins) {
        const endMinutes = currentStart + durationMins;
        if (endMinutes <= workEndMinutes) {
          return {
            startTime: minutesToTime(currentStart),
            endTime: minutesToTime(endMinutes),
          };
        }
      }
    }

    // Move current start to the end of this block
    currentStart = Math.max(currentStart, blockEndMinutes);
  }

  // Check if there's space after the last block within working hours
  if (currentStart < workEndMinutes) {
    const endMinutes = currentStart + durationMins;
    if (endMinutes <= workEndMinutes) {
      return {
        startTime: minutesToTime(currentStart),
        endTime: minutesToTime(endMinutes),
      };
    }
  }

  // No slot within working hours - schedule after the last block or after work end
  // (whichever is later), so the task still gets scheduled
  const lastBlockEnd = existingBlocks.length > 0
    ? Math.max(...existingBlocks.map(b => timeToMinutes(b.endTime)))
    : workEndMinutes;
  const overflowStart = Math.max(currentStart, lastBlockEnd);

  return {
    startTime: minutesToTime(overflowStart),
    endTime: minutesToTime(overflowStart + durationMins),
  };
}
import { publishEvent } from '../lib/websocket/index.js';

/**
 * A re-plan draft may only replace one of the user's confirmed blocks, and a
 * block has at most one replacement draft at a time.
 */
async function assertReplaceable(userId: string, blockId: string, selfId?: string) {
  if (blockId === selfId) throw new ValidationError('블록이 자기 자신을 대체할 수는 없습니다');
  const db = getDb();
  const [target] = await db
    .select({ id: timeBlocks.id, isDraft: timeBlocks.isDraft })
    .from(timeBlocks)
    .where(and(eq(timeBlocks.id, blockId), eq(timeBlocks.userId, userId)))
    .limit(1);
  if (!target) throw new NotFoundError('Time block', blockId);
  if (target.isDraft) throw new ValidationError('replacesBlockId는 확정된 블록만 가리킬 수 있습니다');
  const others = [
    eq(timeBlocks.userId, userId),
    eq(timeBlocks.isDraft, true),
    eq(timeBlocks.replacesBlockId, blockId),
  ];
  if (selfId) others.push(sql`${timeBlocks.id} <> ${selfId}`);
  const [other] = await db.select({ id: timeBlocks.id }).from(timeBlocks).where(and(...others)).limit(1);
  if (other) {
    throw new ConflictError('이 블록을 대체하는 초안이 이미 있습니다. 기존 초안을 지우거나 고친 뒤 다시 시도하세요.', 'replacesBlockId');
  }
}

const timeBlocksRouter = new Hono<{ Variables: AuthVariables }>();
timeBlocksRouter.use('*', auth);

/** GET /time-blocks - List time blocks with filters */
timeBlocksRouter.get('/', requireScopes('time-blocks:read'), zValidator('query', timeBlockFilterSchema), async (c) => {
  const userId = c.get('userId');
  const filters = c.req.valid('query');
  const db = getDb();
  const conditions = [eq(timeBlocks.userId, userId)];

  if (filters.date) conditions.push(eq(timeBlocks.date, filters.date));
  if (filters.from) conditions.push(sql`${timeBlocks.date} >= ${filters.from}`);
  if (filters.to) conditions.push(sql`${timeBlocks.date} <= ${filters.to}`);
  if (filters.taskId) conditions.push(eq(timeBlocks.taskId, filters.taskId));
  if (filters.draft) conditions.push(eq(timeBlocks.isDraft, filters.draft === 'true'));

  const offset = (filters.page - 1) * filters.limit;
  const [countResult] = await db.select({ count: sql<number>`count(*)::int` }).from(timeBlocks).where(and(...conditions));
  const total = countResult?.count || 0;

  const results = await db
    .select({ timeBlock: timeBlocks, task: tasks })
    .from(timeBlocks)
    .leftJoin(tasks, eq(timeBlocks.taskId, tasks.id))
    .where(and(...conditions))
    .orderBy(asc(timeBlocks.date), asc(timeBlocks.startTime), asc(timeBlocks.position))
    .limit(filters.limit)
    .offset(offset);

  return c.json({
    success: true,
    data: results.map(({ timeBlock, task }) => ({ ...timeBlock, task: task || null })),
    meta: { page: filters.page, limit: filters.limit, total, totalPages: Math.ceil(total / filters.limit) },
  });
});

/** POST /time-blocks - Create a new time block */
timeBlocksRouter.post('/', requireScopes('time-blocks:write'), zValidator('json', createTimeBlockSchema), async (c) => {
  const userId = c.get('userId');
  const data = c.req.valid('json');
  const db = getDb();

  if (data.taskId) {
    const [task] = await db.select().from(tasks).where(and(eq(tasks.id, data.taskId), eq(tasks.userId, userId))).limit(1);
    if (!task) throw new NotFoundError('Task', data.taskId);
  }
  if (data.isDraft && data.replacesBlockId) await assertReplaceable(userId, data.replacesBlockId);

  const durationMins = calculateDuration(data.startTime, data.endTime);
  let position = data.position;
  if (position === undefined) {
    const [maxPos] = await db
      .select({ max: sql<number>`COALESCE(MAX(${timeBlocks.position}), -1)` })
      .from(timeBlocks)
      .where(and(eq(timeBlocks.userId, userId), eq(timeBlocks.date, data.date)));
    position = (maxPos?.max ?? -1) + 1;
  }

  const [newTimeBlock] = await db.insert(timeBlocks).values({
    userId, taskId: data.taskId ?? null, title: data.title, description: data.description ?? null,
    date: data.date, startTime: data.startTime, endTime: data.endTime, durationMins, color: data.color, position,
    calendarId: data.isDraft ? null : data.calendarId ?? null,
    externalEventId: data.isDraft ? null : data.externalEventId ?? null,
    isDraft: data.isDraft ?? false,
    replacesBlockId: data.isDraft ? data.replacesBlockId ?? null : null,
  }).returning();

  let task = null;
  if (newTimeBlock?.taskId) {
    [task] = await db.select().from(tasks).where(eq(tasks.id, newTimeBlock.taskId)).limit(1);
  }

  // Publish realtime event (fire and forget)
  if (newTimeBlock) {
    publishEvent(userId, 'timeblock:created', {
      timeBlockId: newTimeBlock.id,
      date: newTimeBlock.date,
    });
  }

  return c.json({ success: true, data: { ...newTimeBlock, task } }, 201);
});

/** POST /time-blocks/quick-schedule - Create a time block from a task */
timeBlocksRouter.post('/quick-schedule', requireScopes('time-blocks:write'), zValidator('json', quickScheduleSchema), async (c) => {
  const userId = c.get('userId');
  const data = c.req.valid('json');
  const db = getDb();

  // Look up the task
  const [task] = await db.select().from(tasks).where(and(eq(tasks.id, data.taskId), eq(tasks.userId, userId))).limit(1);
  if (!task) throw new NotFoundError('Task', data.taskId);

  // Calculate end time from start time + duration
  const endTime = calculateEndTime(data.startTime, data.durationMins);
  const durationMins = data.durationMins;

  // Get next position for this date
  const [maxPos] = await db
    .select({ max: sql<number>`COALESCE(MAX(${timeBlocks.position}), -1)` })
    .from(timeBlocks)
    .where(and(eq(timeBlocks.userId, userId), eq(timeBlocks.date, data.date)));
  const position = (maxPos?.max ?? -1) + 1;

  // Create time block with task's title and link to task
  const [newTimeBlock] = await db.insert(timeBlocks).values({
    userId,
    taskId: data.taskId,
    title: task.title,
    description: task.notes ?? null,
    date: data.date,
    startTime: data.startTime,
    endTime,
    durationMins,
    color: data.color ?? '#3B82F6',
    position,
  }).returning();

  // Publish realtime event (fire and forget)
  if (newTimeBlock) {
    publishEvent(userId, 'timeblock:created', {
      timeBlockId: newTimeBlock.id,
      date: newTimeBlock.date,
    });
  }

  return c.json({ success: true, data: { ...newTimeBlock, task } }, 201);
});

/** POST /time-blocks/auto-schedule - Intelligently schedule a task to the next available time slot */
timeBlocksRouter.post('/auto-schedule', requireScopes('time-blocks:write'), zValidator('json', autoScheduleSchema), async (c) => {
  const userId = c.get('userId');
  const { taskId, currentTime } = c.req.valid('json');
  const db = getDb();

  // Look up the task
  const [task] = await db.select().from(tasks).where(and(eq(tasks.id, taskId), eq(tasks.userId, userId))).limit(1);
  if (!task) throw new NotFoundError('Task', taskId);

  // Determine the date to schedule on (task's scheduledDate or today)
  const scheduleDate = task.scheduledDate ?? new Date().toISOString().split('T')[0]!;

  // Get duration from task or use default of 30 minutes
  const durationMins = task.estimatedMins ?? 30;

  // Get existing time blocks for this date, ordered by start time
  const existingBlocks = await db
    .select({ startTime: timeBlocks.startTime, endTime: timeBlocks.endTime })
    .from(timeBlocks)
    .where(and(eq(timeBlocks.userId, userId), eq(timeBlocks.date, scheduleDate)))
    .orderBy(asc(timeBlocks.startTime));

  // Fetch user preferences for working hours
  const [user] = await db.select({ preferences: users.preferences }).from(users).where(eq(users.id, userId)).limit(1);
  const workStartHour = user?.preferences?.workStartHour ?? DEFAULT_WORK_START_HOUR;
  const workEndHour = user?.preferences?.workEndHour ?? DEFAULT_WORK_END_HOUR;

  // Convert currentTime (HH:mm) to minutes if provided
  const earliestStartMinutes = currentTime ? timeToMinutes(currentTime) : undefined;

  // Find the next available slot (never fails - schedules beyond working hours if needed)
  const slot = findNextAvailableSlot(existingBlocks, durationMins, scheduleDate, earliestStartMinutes, workStartHour, workEndHour);

  // Get next position for this date
  const [maxPos] = await db
    .select({ max: sql<number>`COALESCE(MAX(${timeBlocks.position}), -1)` })
    .from(timeBlocks)
    .where(and(eq(timeBlocks.userId, userId), eq(timeBlocks.date, scheduleDate)));
  const position = (maxPos?.max ?? -1) + 1;

  // Create the time block
  const [newTimeBlock] = await db.insert(timeBlocks).values({
    userId,
    taskId,
    title: task.title,
    description: task.notes ?? null,
    date: scheduleDate,
    startTime: slot.startTime,
    endTime: slot.endTime,
    durationMins,
    color: '#3B82F6',
    position,
  }).returning();

  // Publish realtime event (fire and forget)
  if (newTimeBlock) {
    publishEvent(userId, 'timeblock:created', {
      timeBlockId: newTimeBlock.id,
      date: newTimeBlock.date,
    });
  }

  return c.json({ success: true, data: { ...newTimeBlock, task } }, 201);
});

/**
 * GET /time-blocks/busy?date=YYYY-MM-DD - Busy parts of a local day: synced
 * calendar events plus confirmed (non-draft) blocks, in the user's timezone.
 * `intervals` keeps each source; `merged` joins overlaps for free-slot math.
 */
timeBlocksRouter.get('/busy', requireScopes('time-blocks:read'), zValidator('query', dayQuerySchema), async (c) => {
  const userId = c.get('userId');
  const { date } = c.req.valid('query');
  const db = getDb();

  const [user] = await db.select({ timezone: users.timezone }).from(users).where(eq(users.id, userId)).limit(1);
  const window = localDayWindow(date, date, user?.timezone || 'UTC');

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

  const intervals = computeBusyIntervals(events, blocks, window);
  return c.json({
    success: true,
    data: { date, timezone: window.timezone, intervals, merged: mergeBusy(intervals) },
  });
});

/**
 * GET /time-blocks/slipped?date=YYYY-MM-DD - Confirmed, task-linked blocks of
 * a day that need re-planning, each with reason codes: `ended_incomplete`,
 * `not_started` (5 min past its start, never started) and `overrunning`.
 */
timeBlocksRouter.get('/slipped', requireScopes('time-blocks:read'), zValidator('query', dayQuerySchema), async (c) => {
  const userId = c.get('userId');
  const { date } = c.req.valid('query');
  const db = getDb();
  const [user] = await db.select({ timezone: users.timezone }).from(users).where(eq(users.id, userId)).limit(1);
  const timezone = localDayWindow(date, date, user?.timezone || 'UTC').timezone;
  const now = new Date();

  const rows = await db
    .select({ timeBlock: timeBlocks, task: tasks })
    .from(timeBlocks)
    .innerJoin(tasks, eq(timeBlocks.taskId, tasks.id))
    .where(and(eq(timeBlocks.userId, userId), eq(timeBlocks.date, date), eq(timeBlocks.isDraft, false)))
    .orderBy(asc(timeBlocks.startTime));

  const blocks = rows
    .map(({ timeBlock, task }) => ({
      ...timeBlock,
      task,
      reasons: slipReasons(
        { ...timeBlock, completedAt: task.completedAt, wontDoAt: task.wontDoAt, timerStartedAt: task.timerStartedAt },
        now,
        timezone,
      ),
    }))
    .filter((b) => b.reasons.length > 0);

  return c.json({ success: true, data: { date, timezone, now: now.toISOString(), blocks } });
});

type TimeBlockRow = typeof timeBlocks.$inferSelect;

/**
 * Confirms drafts. A draft that replaces a confirmed block takes over that
 * block's calendar event (so the event moves instead of duplicating) and the
 * old block is deleted. Each returned row says which block it replaced.
 *
 * Each draft is re-read under a row lock, so a retried or concurrent confirm
 * of the same draft skips it instead of confirming it twice. A replacement
 * draft whose original is already gone (replaced by another draft or deleted)
 * fails the whole call: it must not quietly become a second, ordinary block.
 * Everything runs in one transaction, so a failure leaves no partial change.
 */
async function confirmDraftRows(userId: string, drafts: TimeBlockRow[]) {
  const db = getDb();
  return db.transaction(async (tx) => {
    const out: Array<TimeBlockRow & { replacedBlockId: string | null }> = [];
    for (const draft of drafts) {
      const [current] = await tx
        .select()
        .from(timeBlocks)
        .where(and(eq(timeBlocks.id, draft.id), eq(timeBlocks.userId, userId)))
        .for('update')
        .limit(1);
      if (!current?.isDraft) continue;
      let handover: Partial<TimeBlockRow> = {};
      let replacedBlockId: string | null = null;
      if (current.replacesBlockId) {
        const [original] = await tx
          .delete(timeBlocks)
          .where(and(
            eq(timeBlocks.id, current.replacesBlockId),
            eq(timeBlocks.userId, userId),
            eq(timeBlocks.isDraft, false),
          ))
          .returning();
        if (!original) {
          throw new ConflictError(
            `"${current.title}" 초안이 대체하려던 원래 블록이 이미 다른 초안으로 대체되었거나 삭제되었습니다. 이 초안을 지우거나 새로 만들어 주세요.`,
            'replacesBlockId',
          );
        }
        replacedBlockId = original.id;
        if (original.externalEventId) {
          handover = { calendarId: original.calendarId, externalEventId: original.externalEventId };
        }
      }
      const [updated] = await tx
        .update(timeBlocks)
        .set({ isDraft: false, replacesBlockId: null, ...handover, updatedAt: new Date() })
        .where(and(eq(timeBlocks.id, draft.id), eq(timeBlocks.userId, userId)))
        .returning();
      if (updated) out.push({ ...updated, replacedBlockId });
    }
    return out;
  });
}

/**
 * POST /time-blocks/drafts/confirm - Confirm every draft on a day. Returns the
 * confirmed blocks; the web app mirrors them to the calendar afterwards.
 */
timeBlocksRouter.post('/drafts/confirm', requireScopes('time-blocks:write'), zValidator('json', dayQuerySchema), async (c) => {
  const userId = c.get('userId');
  const { date } = c.req.valid('json');
  const drafts = await getDb()
    .select()
    .from(timeBlocks)
    .where(and(eq(timeBlocks.userId, userId), eq(timeBlocks.date, date), eq(timeBlocks.isDraft, true)));
  const confirmed = await confirmDraftRows(userId, drafts);
  if (confirmed.length > 0) publishEvent(userId, 'timeblock:updated', { date });
  for (const row of confirmed) {
    if (row.replacedBlockId) publishEvent(userId, 'timeblock:deleted', { timeBlockId: row.replacedBlockId, date });
  }
  return c.json({ success: true, data: confirmed });
});

/** DELETE /time-blocks/drafts?date=YYYY-MM-DD - Delete every draft on a day. */
timeBlocksRouter.delete('/drafts', requireScopes('time-blocks:write'), zValidator('query', dayQuerySchema), async (c) => {
  const userId = c.get('userId');
  const { date } = c.req.valid('query');
  const db = getDb();
  const deleted = await db
    .delete(timeBlocks)
    .where(and(eq(timeBlocks.userId, userId), eq(timeBlocks.date, date), eq(timeBlocks.isDraft, true)))
    .returning({ id: timeBlocks.id });
  if (deleted.length > 0) publishEvent(userId, 'timeblock:deleted', { date });
  return c.json({ success: true, data: { deleted: deleted.length } });
});

/** POST /time-blocks/:id/confirm - Confirm one draft block (a confirmed one is returned as is). */
timeBlocksRouter.post('/:id/confirm', requireScopes('time-blocks:write'), zValidator('param', z.object({ id: uuidSchema })), async (c) => {
  const userId = c.get('userId');
  const { id } = c.req.valid('param');
  const [block] = await getDb()
    .select()
    .from(timeBlocks)
    .where(and(eq(timeBlocks.id, id), eq(timeBlocks.userId, userId)))
    .limit(1);
  if (!block) throw new NotFoundError('Time block', id);
  if (!block.isDraft) return c.json({ success: true, data: { ...block, replacedBlockId: null } });
  const [updated] = await confirmDraftRows(userId, [block]);
  if (!updated) {
    // A concurrent request confirmed (or deleted) it first.
    const [now] = await getDb()
      .select()
      .from(timeBlocks)
      .where(and(eq(timeBlocks.id, id), eq(timeBlocks.userId, userId)))
      .limit(1);
    if (!now) throw new NotFoundError('Time block', id);
    return c.json({ success: true, data: { ...now, replacedBlockId: null } });
  }
  publishEvent(userId, 'timeblock:updated', { timeBlockId: id, date: updated.date });
  if (updated.replacedBlockId) {
    publishEvent(userId, 'timeblock:deleted', { timeBlockId: updated.replacedBlockId, date: updated.date });
  }
  return c.json({ success: true, data: updated });
});

/** GET /time-blocks/:id - Get a single time block by ID */
timeBlocksRouter.get('/:id', requireScopes('time-blocks:read'), zValidator('param', z.object({ id: uuidSchema })), async (c) => {
  const userId = c.get('userId');
  const { id } = c.req.valid('param');
  const db = getDb();

  const [result] = await db
    .select({ timeBlock: timeBlocks, task: tasks })
    .from(timeBlocks)
    .leftJoin(tasks, eq(timeBlocks.taskId, tasks.id))
    .where(and(eq(timeBlocks.id, id), eq(timeBlocks.userId, userId)))
    .limit(1);

  if (!result) throw new NotFoundError('Time block', id);
  return c.json({ success: true, data: { ...result.timeBlock, task: result.task || null } });
});

/** PATCH /time-blocks/:id - Update a time block */
timeBlocksRouter.patch('/:id', requireScopes('time-blocks:write'), zValidator('param', z.object({ id: uuidSchema })), zValidator('json', updateTimeBlockSchema), async (c) => {
  const userId = c.get('userId');
  const { id } = c.req.valid('param');
  const updates = c.req.valid('json');
  const db = getDb();

  const [existing] = await db.select().from(timeBlocks).where(and(eq(timeBlocks.id, id), eq(timeBlocks.userId, userId))).limit(1);
  if (!existing) throw new NotFoundError('Time block', id);

  if (updates.taskId) {
    const [task] = await db.select().from(tasks).where(and(eq(tasks.id, updates.taskId), eq(tasks.userId, userId))).limit(1);
    if (!task) throw new NotFoundError('Task', updates.taskId);
  }

  const updateData: Record<string, unknown> = { updatedAt: new Date() };
  if (updates.taskId !== undefined) updateData.taskId = updates.taskId;
  if (updates.title !== undefined) updateData.title = updates.title;
  if (updates.description !== undefined) updateData.description = updates.description;
  if (updates.date !== undefined) updateData.date = updates.date;
  if (updates.startTime !== undefined) updateData.startTime = updates.startTime;
  if (updates.endTime !== undefined) updateData.endTime = updates.endTime;
  if (updates.color !== undefined) updateData.color = updates.color;
  if (updates.position !== undefined) updateData.position = updates.position;
  if (updates.calendarId !== undefined) updateData.calendarId = updates.calendarId;
  if (updates.externalEventId !== undefined) updateData.externalEventId = updates.externalEventId;
  if (updates.isDraft !== undefined) updateData.isDraft = updates.isDraft;
  const replaces = updates.replacesBlockId !== undefined ? updates.replacesBlockId : existing.replacesBlockId;
  if (existing.isDraft && updates.isDraft === false && replaces) {
    // Confirming here would skip removing the original block.
    throw new ValidationError('대체 초안은 확정 기능(POST /time-blocks/:id/confirm)으로 확정해 주세요');
  }
  if (updates.replacesBlockId !== undefined) {
    if (updates.replacesBlockId) await assertReplaceable(userId, updates.replacesBlockId, id);
    updateData.replacesBlockId = updates.replacesBlockId;
  }

  if (updates.startTime !== undefined || updates.endTime !== undefined) {
    updateData.durationMins = calculateDuration(updates.startTime ?? existing.startTime, updates.endTime ?? existing.endTime);
  }
  Object.assign(updateData, retimeResetFields(existing, {
    date: updates.date ?? existing.date,
    startTime: updates.startTime ?? existing.startTime,
    endTime: updates.endTime ?? existing.endTime,
  }));

  const [updatedTimeBlock] = await db.update(timeBlocks).set(updateData).where(and(eq(timeBlocks.id, id), eq(timeBlocks.userId, userId))).returning();

  let task = null;
  if (updatedTimeBlock?.taskId) {
    [task] = await db.select().from(tasks).where(eq(tasks.id, updatedTimeBlock.taskId)).limit(1);
  }

  // Publish realtime event (fire and forget)
  if (updatedTimeBlock) {
    publishEvent(userId, 'timeblock:updated', {
      timeBlockId: updatedTimeBlock.id,
      date: updatedTimeBlock.date,
    });
  }

  return c.json({ success: true, data: { ...updatedTimeBlock, task } });
});

/** PATCH /time-blocks/:id/cascade-resize - Resize a block and cascade shift subsequent blocks */
timeBlocksRouter.patch('/:id/cascade-resize', requireScopes('time-blocks:write'), zValidator('param', z.object({ id: uuidSchema })), zValidator('json', cascadeResizeSchema), async (c) => {
  const userId = c.get('userId');
  const { id } = c.req.valid('param');
  const { startTime: newStartTime, endTime: newEndTime } = c.req.valid('json');
  const db = getDb();

  // Fetch the target block
  const [targetBlock] = await db.select().from(timeBlocks).where(and(eq(timeBlocks.id, id), eq(timeBlocks.userId, userId))).limit(1);
  if (!targetBlock) throw new NotFoundError('Time block', id);

  // Fetch all blocks for the same date
  const allBlocks = await db
    .select()
    .from(timeBlocks)
    .where(and(eq(timeBlocks.userId, userId), eq(timeBlocks.date, targetBlock.date)));

  // Only blocks the resized one now overlaps get pushed later; blocks
  // further down the day keep their times. Drafts are never pushed, and
  // resizing a draft changes only that draft.
  const { updatedBlocks: shifts } = calculateCascadeShifts(
    {
      id: targetBlock.id,
      startTime: newStartTime,
      endTime: newEndTime,
      originalStartTime: targetBlock.startTime,
      originalEndTime: targetBlock.endTime,
    },
    blocksToCascade(targetBlock, allBlocks).map((b) => ({ id: b.id, startTime: b.startTime, endTime: b.endTime }))
  );
  const updates = shifts.map((u) => ({
    ...u,
    durationMins: calculateDuration(u.startTime, u.endTime),
  }));

  // Execute all updates in a single transaction
  const updatedBlocks = await db.transaction(async (tx) => {
    const results: typeof timeBlocks.$inferSelect[] = [];

    for (const update of updates) {
      const [updated] = await tx
        .update(timeBlocks)
        .set({
          startTime: update.startTime,
          endTime: update.endTime,
          durationMins: update.durationMins,
          ...retimeResetFields(
            allBlocks.find((b) => b.id === update.id) ?? { date: targetBlock.date, startTime: '', endTime: '' },
            { date: targetBlock.date, startTime: update.startTime, endTime: update.endTime },
          ),
          updatedAt: new Date(),
        })
        .where(and(eq(timeBlocks.id, update.id), eq(timeBlocks.userId, userId)))
        .returning();

      if (updated) {
        results.push(updated);
      }
    }

    return results;
  });

  // Fetch tasks for all updated blocks
  const updatedBlocksWithTasks = await Promise.all(
    updatedBlocks.map(async (block) => {
      let task = null;
      if (block.taskId) {
        [task] = await db.select().from(tasks).where(eq(tasks.id, block.taskId)).limit(1);
      }
      return { ...block, task };
    })
  );

  // Publish realtime events for all updated blocks
  for (const block of updatedBlocks) {
    publishEvent(userId, 'timeblock:updated', {
      timeBlockId: block.id,
      date: block.date,
    });
  }

  return c.json({ success: true, data: updatedBlocksWithTasks });
});

/** DELETE /time-blocks/:id - Delete a time block */
timeBlocksRouter.delete('/:id', requireScopes('time-blocks:write'), zValidator('param', z.object({ id: uuidSchema })), async (c) => {
  const userId = c.get('userId');
  const { id } = c.req.valid('param');
  const db = getDb();

  const [existing] = await db.select().from(timeBlocks).where(and(eq(timeBlocks.id, id), eq(timeBlocks.userId, userId))).limit(1);
  if (!existing) throw new NotFoundError('Time block', id);

  // Drafts that would replace this block go with it.
  const deleted = await db
    .delete(timeBlocks)
    .where(withReplacementDrafts(userId, and(eq(timeBlocks.id, id), eq(timeBlocks.userId, userId))!))
    .returning({ id: timeBlocks.id, date: timeBlocks.date });

  // Publish realtime event (fire and forget)
  publishEvent(userId, 'timeblock:deleted', {
    timeBlockId: id,
    date: existing.date,
  });
  for (const draft of deleted) {
    if (draft.id !== id) publishEvent(userId, 'timeblock:deleted', { timeBlockId: draft.id, date: draft.date });
  }

  return c.json({ success: true, message: 'Time block deleted successfully' });
});

export { timeBlocksRouter };
