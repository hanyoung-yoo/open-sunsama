/**
 * Channel routes: user-defined groups for tasks (Sunsama "streams").
 */
import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import {
  getDb,
  eq,
  and,
  ne,
  channels,
  DEFAULT_CHANNEL_NAME,
} from "@open-sunsama/database";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
  uuidSchema,
} from "@open-sunsama/utils";
import { auth, requireScopes, type AuthVariables } from "../middleware/auth.js";
import { listChannels, nextPosition } from "../lib/channels.js";

const channelsRouter = new Hono<{ Variables: AuthVariables }>();
channelsRouter.use("*", auth);

const colorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a #RRGGBB color");
const nameSchema = z.string().trim().min(1).max(80);

const createChannelSchema = z.object({
  name: nameSchema,
  color: colorSchema.optional(),
  category: z.string().trim().min(1).max(80).optional().nullable(),
});
const updateChannelSchema = z.object({
  name: nameSchema.optional(),
  color: colorSchema.optional(),
  category: z.string().trim().min(1).max(80).optional().nullable(),
  archived: z.boolean().optional(),
});
const reorderSchema = z.object({ ids: z.array(uuidSchema).min(1).max(500) });
const idParam = z.object({ id: uuidSchema });

/** GET /channels - list (creates the default channel on first call) */
channelsRouter.get(
  "/",
  requireScopes("tasks:read"),
  zValidator("query", z.object({ includeArchived: z.enum(["true", "false"]).optional() })),
  async (c) => {
    const userId = c.get("userId");
    const { includeArchived } = c.req.valid("query");
    const rows = await listChannels(getDb(), userId, includeArchived === "true");
    return c.json({ success: true, data: rows });
  }
);

/** POST /channels */
channelsRouter.post(
  "/",
  requireScopes("tasks:write"),
  zValidator("json", createChannelSchema),
  async (c) => {
    const userId = c.get("userId");
    const data = c.req.valid("json");
    const db = getDb();
    const [dup] = await db
      .select({ id: channels.id })
      .from(channels)
      .where(and(eq(channels.userId, userId), eq(channels.name, data.name)))
      .limit(1);
    if (dup) throw new ConflictError(`Channel "${data.name}" already exists`);
    const [row] = await db
      .insert(channels)
      .values({
        userId,
        name: data.name,
        color: data.color ?? "#6366F1",
        category: data.category ?? null,
        position: await nextPosition(db, channels, userId),
      })
      .returning();
    return c.json({ success: true, data: row }, 201);
  }
);

/** POST /channels/reorder - ids in their new order */
channelsRouter.post(
  "/reorder",
  requireScopes("tasks:write"),
  zValidator("json", reorderSchema),
  async (c) => {
    const userId = c.get("userId");
    const { ids } = c.req.valid("json");
    const db = getDb();
    await Promise.all(
      ids.map((id, position) =>
        db
          .update(channels)
          .set({ position, updatedAt: new Date() })
          .where(and(eq(channels.id, id), eq(channels.userId, userId)))
      )
    );
    return c.json({ success: true, data: await listChannels(db, userId, true) });
  }
);

/** PATCH /channels/:id */
channelsRouter.patch(
  "/:id",
  requireScopes("tasks:write"),
  zValidator("param", idParam),
  zValidator("json", updateChannelSchema),
  async (c) => {
    const userId = c.get("userId");
    const { id } = c.req.valid("param");
    const updates = c.req.valid("json");
    const db = getDb();
    const [existing] = await db
      .select()
      .from(channels)
      .where(and(eq(channels.id, id), eq(channels.userId, userId)))
      .limit(1);
    if (!existing) throw new NotFoundError("Channel", id);
    if (updates.name && updates.name !== existing.name) {
      if (existing.name === DEFAULT_CHANNEL_NAME)
        throw new ValidationError("The default channel cannot be renamed");
      const [dup] = await db
        .select({ id: channels.id })
        .from(channels)
        .where(
          and(
            eq(channels.userId, userId),
            eq(channels.name, updates.name),
            ne(channels.id, id)
          )
        )
        .limit(1);
      if (dup) throw new ConflictError(`Channel "${updates.name}" already exists`);
    }
    if (updates.archived && existing.name === DEFAULT_CHANNEL_NAME)
      throw new ValidationError("The default channel cannot be archived");
    const [row] = await db
      .update(channels)
      .set({ ...updates, updatedAt: new Date() })
      .where(and(eq(channels.id, id), eq(channels.userId, userId)))
      .returning();
    return c.json({ success: true, data: row });
  }
);

/** DELETE /channels/:id - tasks keep existing, their channel is cleared */
channelsRouter.delete(
  "/:id",
  requireScopes("tasks:write"),
  zValidator("param", idParam),
  async (c) => {
    const userId = c.get("userId");
    const { id } = c.req.valid("param");
    const db = getDb();
    const [existing] = await db
      .select()
      .from(channels)
      .where(and(eq(channels.id, id), eq(channels.userId, userId)))
      .limit(1);
    if (!existing) throw new NotFoundError("Channel", id);
    if (existing.name === DEFAULT_CHANNEL_NAME)
      throw new ValidationError("The default channel cannot be deleted");
    await db.delete(channels).where(and(eq(channels.id, id), eq(channels.userId, userId)));
    return c.json({ success: true, data: { id } });
  }
);

export { channelsRouter };
