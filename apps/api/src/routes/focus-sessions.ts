/**
 * Focus sessions: pomodoro focus and break intervals.
 */
import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import {
  getDb,
  eq,
  and,
  gte,
  lt,
  desc,
  focusSessions,
  tasks,
} from "@open-sunsama/database";
import { NotFoundError, ValidationError, uuidSchema } from "@open-sunsama/utils";
import { auth, requireScopes, type AuthVariables } from "../middleware/auth.js";

const focusSessionsRouter = new Hono<{ Variables: AuthVariables }>();
focusSessionsRouter.use("*", auth);

const createSchema = z.object({
  taskId: uuidSchema.nullable().optional(),
  kind: z.enum(["focus", "break"]),
  targetMins: z.number().int().positive().max(240),
  startedAt: z.iso.datetime().optional(),
});
const updateSchema = z.object({
  status: z.enum(["completed", "cancelled"]),
  endedAt: z.iso.datetime().optional(),
});

focusSessionsRouter.get(
  "/",
  requireScopes("tasks:read"),
  zValidator(
    "query",
    z.object({
      from: z.iso.datetime({ offset: true }).optional(),
      to: z.iso.datetime({ offset: true }).optional(),
      limit: z.coerce.number().int().min(1).max(500).default(100),
    })
  ),
  async (c) => {
    const userId = c.get("userId");
    const { from, to, limit } = c.req.valid("query");
    const conditions = [eq(focusSessions.userId, userId)];
    if (from) conditions.push(gte(focusSessions.startedAt, new Date(from)));
    if (to) conditions.push(lt(focusSessions.startedAt, new Date(to)));
    const rows = await getDb()
      .select()
      .from(focusSessions)
      .where(and(...conditions))
      .orderBy(desc(focusSessions.startedAt))
      .limit(limit);
    return c.json({ success: true, data: rows });
  }
);

focusSessionsRouter.post(
  "/",
  requireScopes("tasks:write"),
  zValidator("json", createSchema),
  async (c) => {
    const userId = c.get("userId");
    const data = c.req.valid("json");
    const db = getDb();
    if (data.taskId) {
      const [t] = await db
        .select({ id: tasks.id })
        .from(tasks)
        .where(and(eq(tasks.id, data.taskId), eq(tasks.userId, userId)))
        .limit(1);
      if (!t) throw new ValidationError("taskId does not exist");
    }
    const [row] = await db
      .insert(focusSessions)
      .values({
        userId,
        taskId: data.taskId ?? null,
        kind: data.kind,
        targetMins: data.targetMins,
        startedAt: data.startedAt ? new Date(data.startedAt) : new Date(),
      })
      .returning();
    return c.json({ success: true, data: row }, 201);
  }
);

/** PATCH /focus-sessions/:id - finish (completed) or abandon (cancelled) */
focusSessionsRouter.patch(
  "/:id",
  requireScopes("tasks:write"),
  zValidator("param", z.object({ id: uuidSchema })),
  zValidator("json", updateSchema),
  async (c) => {
    const userId = c.get("userId");
    const { id } = c.req.valid("param");
    const { status, endedAt } = c.req.valid("json");
    const [row] = await getDb()
      .update(focusSessions)
      .set({ status, endedAt: endedAt ? new Date(endedAt) : new Date() })
      .where(and(eq(focusSessions.id, id), eq(focusSessions.userId, userId)))
      .returning();
    if (!row) throw new NotFoundError("Focus session", id);
    return c.json({ success: true, data: row });
  }
);

export { focusSessionsRouter };
