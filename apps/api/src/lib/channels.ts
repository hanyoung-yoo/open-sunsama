import {
  and,
  eq,
  asc,
  sql,
  channels,
  type backlogFolders,
  type objectives,
  DEFAULT_CHANNEL_NAME,
  type getDb,
} from "@open-sunsama/database";

type Db = ReturnType<typeof getDb>;

/** Make sure the user has the default channel; safe to call on every list. */
export async function ensureDefaultChannel(db: Db, userId: string) {
  const [existing] = await db
    .select()
    .from(channels)
    .where(and(eq(channels.userId, userId), eq(channels.name, DEFAULT_CHANNEL_NAME)))
    .limit(1);
  if (existing) return existing;
  const [created] = await db
    .insert(channels)
    .values({ userId, name: DEFAULT_CHANNEL_NAME, color: "#6366F1", position: 0 })
    .onConflictDoNothing()
    .returning();
  if (created) return created;
  const [again] = await db
    .select()
    .from(channels)
    .where(and(eq(channels.userId, userId), eq(channels.name, DEFAULT_CHANNEL_NAME)))
    .limit(1);
  return again!;
}

export async function listChannels(db: Db, userId: string, includeArchived: boolean) {
  await ensureDefaultChannel(db, userId);
  const conditions = [eq(channels.userId, userId)];
  if (!includeArchived) conditions.push(eq(channels.archived, false));
  return db
    .select()
    .from(channels)
    .where(and(...conditions))
    .orderBy(asc(channels.position), asc(channels.createdAt));
}

export async function nextPosition(
  db: Db,
  table: typeof channels | typeof backlogFolders | typeof objectives,
  userId: string
): Promise<number> {
  const [row] = await db
    .select({ max: sql<number>`COALESCE(MAX(${table.position}), -1)` })
    .from(table)
    .where(eq(table.userId, userId));
  return (row?.max ?? -1) + 1;
}
