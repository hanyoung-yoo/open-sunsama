/**
 * Records why a task slipped and remembers the user's own chips.
 */
import { eq, users, taskReasons } from '@open-sunsama/database';
import { DEFAULT_REASON_CHIPS, normalizeChips, type TaskReasonKind } from '@open-sunsama/utils';
import type { TimerDb } from '../lib/timer-service.js';

/** How many custom chips a user keeps; the oldest drop off. */
export const MAX_CUSTOM_CHIPS = 20;

export interface ReasonInput {
  kind: TaskReasonKind;
  chips?: string[];
  note?: string | null;
}

/** A reason is worth saving only with a chip or a note: skipping saves nothing. */
export function hasContent(input: { chips?: string[]; note?: string | null }): boolean {
  return normalizeChips(input.chips ?? []).length > 0 || !!input.note?.trim();
}

/** Chips not in the built-in list, appended to the user's own (newest last, capped). */
export function mergeCustomChips(existing: string[] | undefined, used: string[]): string[] | null {
  const builtIn = new Set<string>(DEFAULT_REASON_CHIPS);
  const current = existing ?? [];
  const fresh = used.filter((c) => !builtIn.has(c) && !current.includes(c));
  if (fresh.length === 0) return null;
  return [...current, ...fresh].slice(-MAX_CUSTOM_CHIPS);
}

export async function recordReason(db: TimerDb, userId: string, taskId: string, input: ReasonInput) {
  const chips = normalizeChips(input.chips ?? []);
  const [row] = await db
    .insert(taskReasons)
    .values({ userId, taskId, kind: input.kind, chips, note: input.note?.trim() || null })
    .returning();

  const [user] = await db
    .select({ preferences: users.preferences })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  const merged = mergeCustomChips(user?.preferences?.reasonChips, chips);
  if (merged && user) {
    const preferences = { ...(user.preferences ?? {}), reasonChips: merged } as NonNullable<typeof user.preferences>;
    await db
      .update(users)
      .set({ preferences, updatedAt: new Date() })
      .where(eq(users.id, userId));
  }
  return row ?? null;
}
