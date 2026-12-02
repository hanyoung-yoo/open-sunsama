/**
 * Daily and weekly ritual records: daily wraps (shutdown), daily plans,
 * weekly reviews. Each is one row per user and day (or week), saved with PUT.
 */
import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import {
  getDb,
  eq,
  and,
  gte,
  lte,
  desc,
  dailyWraps,
  dailyPlans,
  weeklyReviews,
} from "@open-sunsama/database";
import { dateSchema } from "@open-sunsama/utils";
import { auth, requireScopes, type AuthVariables } from "../middleware/auth.js";

const dateParam = z.object({ date: dateSchema });
const rangeQuery = z.object({
  from: dateSchema.optional(),
  to: dateSchema.optional(),
  limit: z.coerce.number().int().min(1).max(366).default(60),
});

// ───────────────────────── daily wraps ─────────────────────────
const dailyWrapsRouter = new Hono<{ Variables: AuthVariables }>();
dailyWrapsRouter.use("*", auth);

const wrapSchema = z.object({
  notes: z.string().max(20000).nullable().optional(),
  emoji: z.string().max(16).nullable().optional(),
  highlights: z
    .array(
      z.object({
        taskId: z.string().uuid().optional(),
        title: z.string().min(1).max(500),
        note: z.string().max(2000).optional(),
      })
    )
    .max(50)
    .optional(),
  plannedMins: z.number().int().nonnegative().max(1440 * 7).optional(),
  actualMins: z.number().int().nonnegative().max(1440 * 7).optional(),
});

dailyWrapsRouter.get(
  "/",
  requireScopes("tasks:read"),
  zValidator("query", rangeQuery),
  async (c) => {
    const userId = c.get("userId");
    const { from, to, limit } = c.req.valid("query");
    const conditions = [eq(dailyWraps.userId, userId)];
    if (from) conditions.push(gte(dailyWraps.date, from));
    if (to) conditions.push(lte(dailyWraps.date, to));
    const rows = await getDb()
      .select()
      .from(dailyWraps)
      .where(and(...conditions))
      .orderBy(desc(dailyWraps.date))
      .limit(limit);
    return c.json({ success: true, data: rows });
  }
);

dailyWrapsRouter.get(
  "/:date",
  requireScopes("tasks:read"),
  zValidator("param", dateParam),
  async (c) => {
    const [row] = await getDb()
      .select()
      .from(dailyWraps)
      .where(
        and(
          eq(dailyWraps.userId, c.get("userId")),
          eq(dailyWraps.date, c.req.valid("param").date)
        )
      )
      .limit(1);
    return c.json({ success: true, data: row ?? null });
  }
);

dailyWrapsRouter.put(
  "/:date",
  requireScopes("tasks:write"),
  zValidator("param", dateParam),
  zValidator("json", wrapSchema),
  async (c) => {
    const userId = c.get("userId");
    const { date } = c.req.valid("param");
    const data = c.req.valid("json");
    const [row] = await getDb()
      .insert(dailyWraps)
      .values({ userId, date, ...data })
      .onConflictDoUpdate({
        target: [dailyWraps.userId, dailyWraps.date],
        set: { ...data, updatedAt: new Date() },
      })
      .returning();
    return c.json({ success: true, data: row });
  }
);

// ───────────────────────── daily plans ─────────────────────────
const dailyPlansRouter = new Hono<{ Variables: AuthVariables }>();
dailyPlansRouter.use("*", auth);

const planSchema = z.object({
  text: z.string().max(20000).nullable().optional(),
  /** true marks the ritual finished now; false reopens it. */
  completed: z.boolean().optional(),
});

dailyPlansRouter.get(
  "/",
  requireScopes("tasks:read"),
  zValidator("query", rangeQuery),
  async (c) => {
    const userId = c.get("userId");
    const { from, to, limit } = c.req.valid("query");
    const conditions = [eq(dailyPlans.userId, userId)];
    if (from) conditions.push(gte(dailyPlans.date, from));
    if (to) conditions.push(lte(dailyPlans.date, to));
    const rows = await getDb()
      .select()
      .from(dailyPlans)
      .where(and(...conditions))
      .orderBy(desc(dailyPlans.date))
      .limit(limit);
    return c.json({ success: true, data: rows });
  }
);

dailyPlansRouter.get(
  "/:date",
  requireScopes("tasks:read"),
  zValidator("param", dateParam),
  async (c) => {
    const [row] = await getDb()
      .select()
      .from(dailyPlans)
      .where(
        and(
          eq(dailyPlans.userId, c.get("userId")),
          eq(dailyPlans.date, c.req.valid("param").date)
        )
      )
      .limit(1);
    return c.json({ success: true, data: row ?? null });
  }
);

dailyPlansRouter.put(
  "/:date",
  requireScopes("tasks:write"),
  zValidator("param", dateParam),
  zValidator("json", planSchema),
  async (c) => {
    const userId = c.get("userId");
    const { date } = c.req.valid("param");
    const { text, completed } = c.req.valid("json");
    const set: { text?: string | null; completedAt?: Date | null } = {};
    if (text !== undefined) set.text = text;
    if (completed !== undefined) set.completedAt = completed ? new Date() : null;
    const [row] = await getDb()
      .insert(dailyPlans)
      .values({ userId, date, ...set })
      .onConflictDoUpdate({
        target: [dailyPlans.userId, dailyPlans.date],
        set: { ...set, updatedAt: new Date() },
      })
      .returning();
    return c.json({ success: true, data: row });
  }
);

// ───────────────────────── weekly reviews ─────────────────────────
const weeklyReviewsRouter = new Hono<{ Variables: AuthVariables }>();
weeklyReviewsRouter.use("*", auth);

const reviewSchema = z.object({
  planNotes: z.string().max(20000).nullable().optional(),
  reviewNotes: z.string().max(20000).nullable().optional(),
});
const weekParam = z.object({ weekStart: dateSchema });

weeklyReviewsRouter.get(
  "/:weekStart",
  requireScopes("tasks:read"),
  zValidator("param", weekParam),
  async (c) => {
    const [row] = await getDb()
      .select()
      .from(weeklyReviews)
      .where(
        and(
          eq(weeklyReviews.userId, c.get("userId")),
          eq(weeklyReviews.weekStart, c.req.valid("param").weekStart)
        )
      )
      .limit(1);
    return c.json({ success: true, data: row ?? null });
  }
);

weeklyReviewsRouter.put(
  "/:weekStart",
  requireScopes("tasks:write"),
  zValidator("param", weekParam),
  zValidator("json", reviewSchema),
  async (c) => {
    const userId = c.get("userId");
    const { weekStart } = c.req.valid("param");
    const data = c.req.valid("json");
    const [row] = await getDb()
      .insert(weeklyReviews)
      .values({ userId, weekStart, ...data })
      .onConflictDoUpdate({
        target: [weeklyReviews.userId, weeklyReviews.weekStart],
        set: { ...data, updatedAt: new Date() },
      })
      .returning();
    return c.json({ success: true, data: row });
  }
);

export { dailyWrapsRouter, dailyPlansRouter, weeklyReviewsRouter };
