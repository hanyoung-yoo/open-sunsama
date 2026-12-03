/**
 * Pure rules of the offline edit queue (`offline-queue.ts` does the I/O):
 * what an offline edit records, how edits of the same item fold together,
 * when a replayed edit lost to a newer server change, how a block made
 * offline gets its real id, and how pending edits show in cached data.
 *
 * Everything here is plain JSON, so the queue survives a reload in
 * localStorage. Times are ISO strings; `base` is the item's server
 * `updatedAt` when the first offline edit of it was made.
 */

/** A time block as the caches hold it, in JSON form. */
export interface BlockSnapshot {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  isDraft?: boolean;
  [key: string]: unknown;
}

export type OfflineOp =
  /** A block placed offline (from the drawer); `id` is a temporary one. */
  | {
      kind: "block.create";
      id: string;
      data: {
        taskId?: string;
        title: string;
        startTime: string;
        endTime: string;
        isDraft?: boolean;
        color?: string;
        notes?: string;
        /** A re-plan draft: the confirmed block it would replace. */
        replacesBlockId?: string;
      };
      block: BlockSnapshot;
    }
  /** Moved (time and day) — `useMoveTimeBlock`. */
  | {
      kind: "block.update";
      id: string;
      data: { startTime: string; endTime: string; date: string };
      base: string | null;
      block: BlockSnapshot;
    }
  /** A handle drag — the server's cascade resize. */
  | {
      kind: "block.resize";
      id: string;
      data: { startTime: string; endTime: string };
      base: string | null;
      block: BlockSnapshot;
    }
  | { kind: "block.confirm"; id: string; base: string | null; block: BlockSnapshot }
  | { kind: "block.delete"; id: string; base: string | null }
  | {
      kind: "task.complete";
      id: string;
      completed: boolean;
      /** When it was ticked, as the cache shows it. */
      completedAt: string | null;
      base: string | null;
    }
  | { kind: "task.move"; id: string; targetDate: string | null; base: string | null }
  | {
      kind: "event.update";
      id: string;
      patch: { startTime: string; endTime: string; timezone?: string | null };
      base: string | null;
    };

export const TEMP_ID_PREFIX = "offline-";

export function isTempId(id: string): boolean {
  return id.startsWith(TEMP_ID_PREFIX);
}

type BlockOp = Extract<OfflineOp, { kind: `block.${string}` }>;

function isBlockOp(op: OfflineOp): op is BlockOp {
  return op.kind.startsWith("block.");
}

function earliest(a: string | null, b: string | null): string | null {
  if (a === null) return b;
  if (b === null) return a;
  return a < b ? a : b;
}

/**
 * The queue with `op` added. Edits of one item fold into one, so replay
 * sends the last value once:
 *
 * - any change to a block made offline goes into its create; deleting it
 *   drops it altogether;
 * - repeated moves, resizes or event changes keep the last value, at the
 *   place of the first;
 * - deleting a block drops its pending changes;
 * - ticking or moving a task keeps the last state.
 *
 * A folded edit keeps the oldest `base`: the server state it started from.
 */
export function enqueue(queue: readonly OfflineOp[], op: OfflineOp): OfflineOp[] {
  if (isBlockOp(op) && op.kind !== "block.create") {
    const createAt = queue.findIndex((q) => q.kind === "block.create" && q.id === op.id);
    if (createAt !== -1) {
      const create = queue[createAt] as Extract<OfflineOp, { kind: "block.create" }>;
      if (op.kind === "block.delete") return queue.filter((q) => q.id !== op.id || !isBlockOp(q));
      const next = [...queue];
      next[createAt] = {
        ...create,
        data: {
          ...create.data,
          ...("data" in op ? { startTime: op.data.startTime, endTime: op.data.endTime } : {}),
          ...(op.kind === "block.confirm" ? { isDraft: false } : {}),
        },
        block: op.block,
      };
      return next;
    }
  }

  if (op.kind === "block.delete") {
    let base = op.base;
    const kept = queue.filter((q) => {
      if (!isBlockOp(q) || q.id !== op.id) return true;
      if ("base" in q) base = earliest(base, q.base);
      return false;
    });
    return [...kept, { ...op, base }];
  }

  const same = queue.findIndex((q) => q.kind === op.kind && q.id === op.id);
  if (same === -1) return [...queue, op];
  const prior = queue[same]!;
  const next = [...queue];
  const base = "base" in prior && "base" in op ? earliest(prior.base, op.base) : null;
  next[same] =
    op.kind === "event.update" && prior.kind === "event.update"
      ? { ...op, patch: { ...prior.patch, ...op.patch }, base }
      : ({ ...op, base } as OfflineOp);
  return next;
}

/** The queue after a block made offline was created as `realId`. */
export function replaceId(queue: readonly OfflineOp[], tempId: string, realId: string): OfflineOp[] {
  return queue.map((op) => {
    if (!isBlockOp(op) || op.id !== tempId) return op;
    const renamed = { ...op, id: realId } as BlockOp;
    if ("block" in renamed) renamed.block = { ...renamed.block, id: realId };
    return renamed;
  });
}

/**
 * True when the server changed the item after the offline edit began:
 * the server wins and the edit is dropped. Items this replay already
 * wrote (`touchedByReplay`) changed because of us, not someone else.
 */
export function isConflict(p: {
  base: string | null;
  serverUpdatedAt: string | Date | null | undefined;
  touchedByReplay: boolean;
}): boolean {
  if (p.touchedByReplay || !p.base || !p.serverUpdatedAt) return false;
  return new Date(p.serverUpdatedAt).getTime() > new Date(p.base).getTime();
}

// --- Showing pending edits in cached data --------------------------------

interface BlockListFilters {
  date?: string;
  from?: string;
  to?: string;
}

/** Whether a block of `date` belongs in a list fetched with `filters`. */
function listHolds(filters: unknown, date: string): boolean | null {
  if (!filters || typeof filters !== "object") return null;
  const f = filters as BlockListFilters & Record<string, unknown>;
  if (f.date) return f.date === date;
  if (f.from && f.to) return f.from <= date && date <= f.to;
  return null; // filtered some other way: only patch what's there
}

function sameFields(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  for (const key of Object.keys(b)) {
    const x = a[key];
    const y = b[key];
    const xs = x instanceof Date ? x.toISOString() : x;
    const ys = y instanceof Date ? y.toISOString() : y;
    if (xs !== ys) return false;
  }
  return true;
}

/**
 * A cached block list with the pending edits shown: changed blocks moved,
 * deleted ones gone, offline ones added where their day belongs. The same
 * array comes back when nothing changes.
 */
export function overlayBlocks<T extends { id: string }>(
  list: readonly T[],
  filters: unknown,
  queue: readonly OfflineOp[]
): readonly T[] {
  let out = list as T[];
  let changed = false;
  const write = (next: T[]) => {
    out = next;
    changed = true;
  };
  for (const op of queue) {
    if (!isBlockOp(op)) continue;
    const at = out.findIndex((b) => b.id === op.id);
    if (op.kind === "block.delete") {
      if (at !== -1) write(out.filter((b) => b.id !== op.id));
      continue;
    }
    const block = op.block;
    const holds = listHolds(filters, block.date);
    if (at === -1) {
      if (holds) write([...out, block as unknown as T]);
      continue;
    }
    if (holds === false) {
      write(out.filter((b) => b.id !== op.id));
      continue;
    }
    const current = out[at] as unknown as Record<string, unknown>;
    if (!sameFields(current, block)) {
      const next = [...out];
      next[at] = { ...current, ...block } as unknown as T;
      write(next);
    }
  }
  return changed ? out : list;
}

/** A cached task (or task list) with pending ticks and moves applied. */
export function overlayTask<T extends { id: string }>(task: T, queue: readonly OfflineOp[]): T {
  let out = task;
  for (const op of queue) {
    if (op.id !== task.id) continue;
    const patch =
      op.kind === "task.complete"
        ? { completedAt: op.completedAt }
        : op.kind === "task.move"
          ? { scheduledDate: op.targetDate }
          : null;
    if (patch && !sameFields(out as unknown as Record<string, unknown>, patch)) {
      out = { ...out, ...patch };
    }
  }
  return out;
}

export function overlayTasks<T extends { id: string }>(list: readonly T[], queue: readonly OfflineOp[]): readonly T[] {
  let changed = false;
  const next = list.map((t) => {
    const o = overlayTask(t, queue);
    if (o !== t) changed = true;
    return o;
  });
  return changed ? next : list;
}

/** A cached event range with pending moves and resizes applied. */
export function overlayEvents<T extends { id: string }>(list: readonly T[], queue: readonly OfflineOp[]): readonly T[] {
  let changed = false;
  const next = list.map((ev) => {
    let out = ev;
    for (const op of queue) {
      if (op.kind !== "event.update" || op.id !== ev.id) continue;
      if (!sameFields(out as unknown as Record<string, unknown>, op.patch)) {
        out = { ...out, ...op.patch };
      }
    }
    if (out !== ev) changed = true;
    return out;
  });
  return changed ? next : list;
}
