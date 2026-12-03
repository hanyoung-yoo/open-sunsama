/**
 * Metacognition routes: won't-do, carry-over and the reasons behind slips,
 * plus the weekly insights that read them back.
 *
 *   POST   /tasks/:id/wont-do     { chips?, note? }  close a task as won't-do
 *   DELETE /tasks/:id/wont-do                        reopen it
 *   POST   /tasks/:id/carry-over  { scheduledDate, chips?, note? }
 *   GET    /tasks/:id/reasons
 *   POST   /tasks/:id/reasons     { kind, chips?, note? }
 *   GET    /insights/reasons?from&to
 *   GET    /insights/weekly?weekStart   (incl. startRate: blocks started within ±10 min)
 */
import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import {
  getDb, eq, and, desc, gte, lte, lt, gt, isNull, isNotNull, sql,
  tasks, taskReasons, users, timeBlocks,
} from '@open-sunsama/database';
import {
  NotFoundError, ValidationError, uuidSchema, dateSchema,
  TASK_REASON_KINDS, MAX_REASON_CHIPS, MAX_REASON_CHIP_LENGTH,
} from '@open-sunsama/utils';
import { auth, requireScopes, type AuthVariables } from '../middleware/auth.js';
import { publishEvent } from '../lib/websocket/index.js';
import { stopTimerFields } from '../lib/timer.js';
import { logWorkSession, stopSubtaskTimers } from '../lib/timer-service.js';
import { moveBlocksWithTasks } from '../services/task-blocks.js';
import { recordReason, hasContent } from '../services/task-reasons.js';
import { localDayWindow, addDaysToDate } from '../lib/calendar-day-window.js';
import {
  buildWeeklyInsights, mondayOf, localDate, ACCURACY_WEEKS,
} from '../services/weekly-insights.js';

const reasonBody = {
  chips: z.array(z.string().max(MAX_REASON_CHIP_LENGTH + 5)).max(MAX_REASON_CHIPS * 2).optional(),
  note: z.string().max(1000).optional().nullable(),
};
const idParam = zValidator('param', z.object({ id: uuidSchema }));

async function loadTask(userId: string, id: string) {
  const [task] = await getDb()
    .select()
    .from(tasks)
    .where(and(eq(tasks.id, id), eq(tasks.userId, userId)))
    .limit(1);
  if (!task) throw new NotFoundError('Task', id);
  return task;
}

export const taskReasonsRouter = new Hono<{ Variables: AuthVariables }>();
taskReasonsRouter.use('*', auth);

/** Close a task as won't-do, with an optional reason. Stops its timer. */
taskReasonsRouter.post(
  '/:id/wont-do',
  requireScopes('tasks:write'),
  idParam,
  zValidator('json', z.object(reasonBody)),
  async (c) => {
    const userId = c.get('userId');
    const { id } = c.req.valid('param');
    const body = c.req.valid('json');
    const db = getDb();
    const existing = await loadTask(userId, id);

    const now = new Date();
    const set: Record<string, unknown> = { wontDoAt: now, completedAt: null, updatedAt: now };
    if (existing.timerStartedAt) Object.assign(set, stopTimerFields(existing));
    await stopSubtaskTimers(db, userId, { taskId: id });
    const [updated] = await db
      .update(tasks)
      .set(set)
      .where(and(eq(tasks.id, id), eq(tasks.userId, userId)))
      .returning();
    if (existing.timerStartedAt) {
      await logWorkSession(db, existing);
      publishEvent(userId, 'timer:stopped', { taskId: id, actualMins: set.actualMins as number });
    }
    const reason = hasContent(body)
      ? await recordReason(db, userId, id, { kind: 'wont_do', ...body })
      : null;

    publishEvent(userId, 'task:updated', { taskId: id, scheduledDate: existing.scheduledDate });
    return c.json({ success: true, data: { task: updated, reason } });
  }
);

/** Reopen a won't-do task. Its recorded reasons stay. */
taskReasonsRouter.delete('/:id/wont-do', requireScopes('tasks:write'), idParam, async (c) => {
  const userId = c.get('userId');
  const { id } = c.req.valid('param');
  const existing = await loadTask(userId, id);
  const [updated] = await getDb()
    .update(tasks)
    .set({ wontDoAt: null, updatedAt: new Date() })
    .where(and(eq(tasks.id, id), eq(tasks.userId, userId)))
    .returning();
  publishEvent(userId, 'task:updated', { taskId: id, scheduledDate: existing.scheduledDate });
  return c.json({ success: true, data: updated });
});

/**
 * Carry an unfinished task to another day (or the backlog with null), the
 * way the midnight rollover does: rolloverCount goes up by one and its
 * blocks move along. A reason is recorded when one is given.
 */
taskReasonsRouter.post(
  '/:id/carry-over',
  requireScopes('tasks:write'),
  idParam,
  zValidator('json', z.object({ scheduledDate: dateSchema.nullable(), ...reasonBody })),
  async (c) => {
    const userId = c.get('userId');
    const { id } = c.req.valid('param');
    const { scheduledDate, ...body } = c.req.valid('json');
    const db = getDb();
    const existing = await loadTask(userId, id);
    if (existing.completedAt || existing.wontDoAt) {
      throw new ValidationError('Only open tasks can be carried over');
    }

    const [updated] = await db
      .update(tasks)
      .set({
        scheduledDate,
        rolloverCount: sql`${tasks.rolloverCount} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(tasks.id, id), eq(tasks.userId, userId)))
      .returning();
    if (existing.scheduledDate !== scheduledDate) {
      const moved = await moveBlocksWithTasks(userId, [{ taskId: id, from: existing.scheduledDate }], scheduledDate, db);
      if (moved > 0) publishEvent(userId, 'timeblock:updated', { taskId: id });
    }
    const reason = hasContent(body)
      ? await recordReason(db, userId, id, { kind: 'incomplete', ...body })
      : null;

    publishEvent(userId, 'task:updated', { taskId: id, scheduledDate });
    return c.json({ success: true, data: { task: updated, reason } });
  }
);

taskReasonsRouter.get('/:id/reasons', requireScopes('tasks:read'), idParam, async (c) => {
  const userId = c.get('userId');
  const { id } = c.req.valid('param');
  const rows = await getDb()
    .select()
    .from(taskReasons)
    .where(and(eq(taskReasons.taskId, id), eq(taskReasons.userId, userId)))
    .orderBy(desc(taskReasons.createdAt));
  return c.json({ success: true, data: rows });
});

taskReasonsRouter.post(
  '/:id/reasons',
  requireScopes('tasks:write'),
  idParam,
  zValidator('json', z.object({ kind: z.enum(TASK_REASON_KINDS), ...reasonBody })),
  async (c) => {
    const userId = c.get('userId');
    const { id } = c.req.valid('param');
    const body = c.req.valid('json');
    if (!hasContent(body)) throw new ValidationError('Pick a chip or write a note');
    await loadTask(userId, id);
    const reason = await recordReason(getDb(), userId, id, body);
    return c.json({ success: true, data: reason }, 201);
  }
);

export const insightsRouter = new Hono<{ Variables: AuthVariables }>();
insightsRouter.use('*', auth);

async function userTimezone(userId: string): Promise<string> {
  const [user] = await getDb()
    .select({ timezone: users.timezone })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return user?.timezone || 'UTC';
}

/** Reasons recorded between two local days (inclusive). */
insightsRouter.get(
  '/reasons',
  requireScopes('tasks:read'),
  zValidator('query', z.object({ from: dateSchema, to: dateSchema, kind: z.enum(TASK_REASON_KINDS).optional() })),
  async (c) => {
    const userId = c.get('userId');
    const { from, to, kind } = c.req.valid('query');
    const window = localDayWindow(from, to, await userTimezone(userId));
    const conditions = [
      eq(taskReasons.userId, userId),
      gte(taskReasons.createdAt, window.start),
      lt(taskReasons.createdAt, window.end),
    ];
    if (kind) conditions.push(eq(taskReasons.kind, kind));
    const rows = await getDb()
      .select({ reason: taskReasons, taskTitle: tasks.title })
      .from(taskReasons)
      .innerJoin(tasks, eq(tasks.id, taskReasons.taskId))
      .where(and(...conditions))
      .orderBy(desc(taskReasons.createdAt));
    return c.json({ success: true, data: rows.map((r) => ({ ...r.reason, taskTitle: r.taskTitle })) });
  }
);

/**
 * The weekly metacognition dashboard: Monday-Sunday in the user's timezone.
 * `weekStart` may be any day of the week; it is moved to that week's Monday.
 */
insightsRouter.get(
  '/weekly',
  requireScopes('tasks:read'),
  zValidator('query', z.object({ weekStart: dateSchema.optional() })),
  async (c) => {
    const userId = c.get('userId');
    const timezone = await userTimezone(userId);
    const weekStart = mondayOf(c.req.valid('query').weekStart ?? localDate(new Date(), timezone));
    const weekEnd = addDaysToDate(weekStart, 6);
    const week = localDayWindow(weekStart, weekEnd, timezone);
    const trend = localDayWindow(addDaysToDate(weekStart, -7 * (ACCURACY_WEEKS - 1)), weekEnd, timezone);
    const db = getDb();

    const [planned, reasons, completedForAccuracy, mostRolled, blocks] = await Promise.all([
      db
        .select({ scheduledDate: tasks.scheduledDate, completedAt: tasks.completedAt, wontDoAt: tasks.wontDoAt })
        .from(tasks)
        .where(and(
          eq(tasks.userId, userId),
          gte(tasks.scheduledDate, weekStart),
          lte(tasks.scheduledDate, weekEnd),
          isNull(tasks.archivedAt),
        )),
      db
        .select({ kind: taskReasons.kind, chips: taskReasons.chips })
        .from(taskReasons)
        .where(and(
          eq(taskReasons.userId, userId),
          gte(taskReasons.createdAt, week.start),
          lt(taskReasons.createdAt, week.end),
        )),
      db
        .select({ completedAt: tasks.completedAt, estimatedMins: tasks.estimatedMins, actualMins: tasks.actualMins })
        .from(tasks)
        .where(and(
          eq(tasks.userId, userId),
          isNotNull(tasks.completedAt),
          gte(tasks.completedAt, trend.start),
          lt(tasks.completedAt, trend.end),
        )),
      db
        .select({ id: tasks.id, title: tasks.title, rolloverCount: tasks.rolloverCount, scheduledDate: tasks.scheduledDate })
        .from(tasks)
        .where(and(
          eq(tasks.userId, userId),
          gt(tasks.rolloverCount, 0),
          isNull(tasks.completedAt),
          isNull(tasks.wontDoAt),
          isNull(tasks.archivedAt),
        ))
        .orderBy(desc(tasks.rolloverCount))
        .limit(5),
      db
        .select({
          date: timeBlocks.date,
          startTime: timeBlocks.startTime,
          endTime: timeBlocks.endTime,
          startedAt: timeBlocks.startedAt,
        })
        .from(timeBlocks)
        .where(and(
          eq(timeBlocks.userId, userId),
          eq(timeBlocks.isDraft, false),
          isNotNull(timeBlocks.taskId),
          gte(timeBlocks.date, weekStart),
          lte(timeBlocks.date, weekEnd),
        )),
    ]);

    return c.json({
      success: true,
      data: buildWeeklyInsights({ weekStart, timezone, planned, reasons, completedForAccuracy, mostRolled, blocks }),
    });
  }
);
