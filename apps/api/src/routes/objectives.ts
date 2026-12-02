/**
 * Weekly objective routes.
 */
import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import {
  getDb,
  eq,
  and,
  asc,
  objectives,
} from "@open-sunsama/database";
import { NotFoundError, dateSchema, uuidSchema } from "@open-sunsama/utils";
import { auth, requireScopes, type AuthVariables } from "../middleware/auth.js";
import { nextPosition } from "../lib/channels.js";
import { assertTaskRefsOwned } from "../lib/ownership.js";

const objectivesRouter = new Hono<{ Variables: AuthVariables }>();
objectivesRouter.use("*", auth);

const idParam = z.object({ id: uuidSchema });
const fields = {
  text: z.string().trim().min(1).max(500),
  timeEstimateMins: z.number().int().positive().max(10080).nullable(),
  channelId: uuidSchema.nullable(),
  notes: z.string().max(5000).nullable(),
  completedAt: z.iso.datetime().nullable(),
};
const createSchema = z.object({
  text: fields.text,
  periodStart: dateSchema,
  timeEstimateMins: fields.timeEstimateMins.optional(),
  channelId: fields.channelId.optional(),
  notes: fields.notes.optional(),
});
const updateSchema = z.object({
  text: fields.text.optional(),
  periodStart: dateSchema.optional(),
  timeEstimateMins: fields.timeEstimateMins.optional(),
  channelId: fields.channelId.optional(),
  notes: fields.notes.optional(),
  completedAt: fields.completedAt.optional(),
});

/** GET /objectives?periodStart=YYYY-MM-DD (week start) */
objectivesRouter.get(
  "/",
  requireScopes("tasks:read"),
  zValidator("query", z.object({ periodStart: dateSchema.optional() })),
  async (c) => {
    const userId = c.get("userId");
    const { periodStart } = c.req.valid("query");
    const conditions = [eq(objectives.userId, userId)];
    if (periodStart) conditions.push(eq(objectives.periodStart, periodStart));
    const rows = await getDb()
      .select()
      .from(objectives)
      .where(and(...conditions))
      .orderBy(asc(objectives.periodStart), asc(objectives.position));
    return c.json({ success: true, data: rows });
  }
);

objectivesRouter.post(
  "/",
  requireScopes("tasks:write"),
  zValidator("json", createSchema),
  async (c) => {
    const userId = c.get("userId");
    const data = c.req.valid("json");
    const db = getDb();
    await assertTaskRefsOwned(db, userId, { channelId: data.channelId });
    const [row] = await db
      .insert(objectives)
      .values({
        userId,
        text: data.text,
        periodStart: data.periodStart,
        timeEstimateMins: data.timeEstimateMins ?? null,
        channelId: data.channelId ?? null,
        notes: data.notes ?? null,
        position: await nextPosition(db, objectives, userId),
      })
      .returning();
    return c.json({ success: true, data: row }, 201);
  }
);

objectivesRouter.post(
  "/reorder",
  requireScopes("tasks:write"),
  zValidator("json", z.object({ ids: z.array(uuidSchema).min(1).max(500) })),
  async (c) => {
    const userId = c.get("userId");
    const { ids } = c.req.valid("json");
    const db = getDb();
    await Promise.all(
      ids.map((id, position) =>
        db
          .update(objectives)
          .set({ position, updatedAt: new Date() })
          .where(and(eq(objectives.id, id), eq(objectives.userId, userId)))
      )
    );
    return c.json({ success: true, data: { ids } });
  }
);

objectivesRouter.patch(
  "/:id",
  requireScopes("tasks:write"),
  zValidator("param", idParam),
  zValidator("json", updateSchema),
  async (c) => {
    const userId = c.get("userId");
    const { id } = c.req.valid("param");
    const { completedAt, ...rest } = c.req.valid("json");
    const db = getDb();
    await assertTaskRefsOwned(db, userId, { channelId: rest.channelId });
    const set: Record<string, unknown> = { ...rest, updatedAt: new Date() };
    if (completedAt !== undefined)
      set.completedAt = completedAt ? new Date(completedAt) : null;
    const [row] = await db
      .update(objectives)
      .set(set)
      .where(and(eq(objectives.id, id), eq(objectives.userId, userId)))
      .returning();
    if (!row) throw new NotFoundError("Objective", id);
    return c.json({ success: true, data: row });
  }
);

objectivesRouter.delete(
  "/:id",
  requireScopes("tasks:write"),
  zValidator("param", idParam),
  async (c) => {
    const userId = c.get("userId");
    const { id } = c.req.valid("param");
    const [row] = await getDb()
      .delete(objectives)
      .where(and(eq(objectives.id, id), eq(objectives.userId, userId)))
      .returning({ id: objectives.id });
    if (!row) throw new NotFoundError("Objective", id);
    return c.json({ success: true, data: { id } });
  }
);

export { objectivesRouter };
