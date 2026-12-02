/**
 * Backlog folder routes: named folders that group backlog tasks.
 */
import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { getDb, eq, and, asc, backlogFolders } from "@open-sunsama/database";
import { NotFoundError, uuidSchema } from "@open-sunsama/utils";
import { auth, requireScopes, type AuthVariables } from "../middleware/auth.js";
import { nextPosition } from "../lib/channels.js";

const backlogFoldersRouter = new Hono<{ Variables: AuthVariables }>();
backlogFoldersRouter.use("*", auth);

const nameSchema = z.string().trim().min(1).max(120);
const idParam = z.object({ id: uuidSchema });

async function listFolders(userId: string) {
  return getDb()
    .select()
    .from(backlogFolders)
    .where(eq(backlogFolders.userId, userId))
    .orderBy(asc(backlogFolders.position), asc(backlogFolders.createdAt));
}

backlogFoldersRouter.get("/", requireScopes("tasks:read"), async (c) => {
  return c.json({ success: true, data: await listFolders(c.get("userId")) });
});

backlogFoldersRouter.post(
  "/",
  requireScopes("tasks:write"),
  zValidator("json", z.object({ name: nameSchema })),
  async (c) => {
    const userId = c.get("userId");
    const { name } = c.req.valid("json");
    const db = getDb();
    const [row] = await db
      .insert(backlogFolders)
      .values({ userId, name, position: await nextPosition(db, backlogFolders, userId) })
      .returning();
    return c.json({ success: true, data: row }, 201);
  }
);

backlogFoldersRouter.post(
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
          .update(backlogFolders)
          .set({ position, updatedAt: new Date() })
          .where(and(eq(backlogFolders.id, id), eq(backlogFolders.userId, userId)))
      )
    );
    return c.json({ success: true, data: await listFolders(userId) });
  }
);

backlogFoldersRouter.patch(
  "/:id",
  requireScopes("tasks:write"),
  zValidator("param", idParam),
  zValidator("json", z.object({ name: nameSchema })),
  async (c) => {
    const userId = c.get("userId");
    const { id } = c.req.valid("param");
    const { name } = c.req.valid("json");
    const [row] = await getDb()
      .update(backlogFolders)
      .set({ name, updatedAt: new Date() })
      .where(and(eq(backlogFolders.id, id), eq(backlogFolders.userId, userId)))
      .returning();
    if (!row) throw new NotFoundError("Backlog folder", id);
    return c.json({ success: true, data: row });
  }
);

/** DELETE - tasks in the folder move out of it (FK sets null). */
backlogFoldersRouter.delete(
  "/:id",
  requireScopes("tasks:write"),
  zValidator("param", idParam),
  async (c) => {
    const userId = c.get("userId");
    const { id } = c.req.valid("param");
    const [row] = await getDb()
      .delete(backlogFolders)
      .where(and(eq(backlogFolders.id, id), eq(backlogFolders.userId, userId)))
      .returning({ id: backlogFolders.id });
    if (!row) throw new NotFoundError("Backlog folder", id);
    return c.json({ success: true, data: { id } });
  }
);

export { backlogFoldersRouter };
