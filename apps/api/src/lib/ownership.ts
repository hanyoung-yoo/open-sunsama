/**
 * Checks that a referenced row (channel, folder, objective) belongs to the
 * caller, so a task can never point at another user's data.
 */
import {
  and,
  eq,
  channels,
  backlogFolders,
  objectives,
  type getDb,
} from "@open-sunsama/database";
import { ValidationError } from "@open-sunsama/utils";

type Db = Pick<ReturnType<typeof getDb>, "select">;

export interface TaskRefs {
  channelId?: string | null;
  backlogFolderId?: string | null;
  objectiveId?: string | null;
}

export async function assertTaskRefsOwned(
  db: Db,
  userId: string,
  refs: TaskRefs
): Promise<void> {
  const checks: Array<[string, string | null | undefined, () => Promise<unknown[]>]> = [
    [
      "channelId",
      refs.channelId,
      () =>
        db
          .select({ id: channels.id })
          .from(channels)
          .where(and(eq(channels.id, refs.channelId!), eq(channels.userId, userId)))
          .limit(1),
    ],
    [
      "backlogFolderId",
      refs.backlogFolderId,
      () =>
        db
          .select({ id: backlogFolders.id })
          .from(backlogFolders)
          .where(
            and(
              eq(backlogFolders.id, refs.backlogFolderId!),
              eq(backlogFolders.userId, userId)
            )
          )
          .limit(1),
    ],
    [
      "objectiveId",
      refs.objectiveId,
      () =>
        db
          .select({ id: objectives.id })
          .from(objectives)
          .where(
            and(eq(objectives.id, refs.objectiveId!), eq(objectives.userId, userId))
          )
          .limit(1),
    ],
  ];
  for (const [field, value, run] of checks) {
    if (!value) continue;
    const rows = await run();
    if (rows.length === 0) {
      throw new ValidationError(`${field} does not exist`, { [field]: ["Not found"] });
    }
  }
}
