import type { QueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { isApiError } from "@open-sunsama/api-client";
import type { CalendarEvent, Task, TimeBlock } from "@open-sunsama/types";
import { getApi, getApiClient } from "@/lib/api";
import { toast } from "@/hooks/use-toast";
import { mirrorSync, type MirrorBlock } from "@/lib/calendar-mirror";
import {
  createTimeBlockWithMirror,
  deleteTimeBlockWithMirror,
  updateTimeBlockWithMirror,
} from "@/lib/time-block-writes";
import {
  TEMP_ID_PREFIX,
  enqueue,
  isConflict,
  isTempId,
  overlayBlocks,
  overlayEvents,
  overlayTask,
  overlayTasks,
  replaceId,
  type BlockSnapshot,
  type OfflineOp,
} from "./offline-ops";
import { OfflineSaveError } from "./offline";

/**
 * The offline edit queue. While the device is offline, the calendar's
 * edits (block move / resize / confirm / delete / place, a task's tick or
 * day, a calendar event's time) show at once and wait here, in
 * localStorage, instead of failing. Back online they're sent in order;
 * one the server changed meanwhile is dropped in favour of the server.
 *
 * Calendar mirroring runs on replay, through the same write functions as
 * an online edit: nothing is written to Google while offline.
 *
 * Why not React Query's paused mutations: resuming them after a reload
 * needs a default `mutationFn` per mutation key, and they can't fold edits
 * together, check the server's `updatedAt` first or swap a temporary id.
 */

const STORAGE_KEY = "open_sunsama_offline_queue_v1";
/** First retry after a send that found no connection; doubles up to a minute. */
const RETRY_MIN_MS = 5_000;
const RETRY_MAX_MS = 60_000;
let retryMs = RETRY_MIN_MS;

function load(): OfflineOp[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as OfflineOp[]) : [];
  } catch {
    return [];
  }
}

let queue: OfflineOp[] = typeof window === "undefined" ? [] : load();
const listeners = new Set<() => void>();
let client: QueryClient | null = null;

function save(next: OfflineOp[]) {
  queue = next;
  try {
    if (next.length) localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* quota or private mode: the queue still lives in memory */
  }
  listeners.forEach((l) => l());
  if (client) overlayAll(client);
}

export function pendingEditCount(): number {
  return queue.length;
}

export function subscribePendingEdits(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

function isOnline(): boolean {
  return typeof navigator === "undefined" || navigator.onLine;
}

/**
 * Whether an edit goes to the queue: offline, or while earlier edits are
 * still being sent (so a newer edit never overtakes them).
 */
export function shouldQueueEdit(): boolean {
  return !isOnline() || queue.length > 0;
}

function queueEdit(op: OfflineOp) {
  save(enqueue(queue, op));
  if (isOnline() && client) void flushOfflineEdits(client);
}

// --- Showing pending edits in the caches ---------------------------------

let applying = false;

function overlayQuery(qc: QueryClient, key: readonly unknown[], data: unknown, updatedAt: number) {
  if (data == null) return;
  let next: unknown = data;
  if (key[0] === "timeBlocks" && key[1] === "list" && Array.isArray(data)) {
    next = overlayBlocks(data as { id: string }[], key[2], queue);
  } else if (key[0] === "tasks" && key[1] === "list" && Array.isArray(data)) {
    next = overlayTasks(data as { id: string }[], queue);
  } else if (key[0] === "tasks" && key[1] === "detail" && typeof data === "object") {
    next = overlayTask(data as { id: string }, queue);
  } else if (key[0] === "calendars" && key[1] === "events" && Array.isArray(data)) {
    next = overlayEvents(data as { id: string }[], queue);
  }
  if (next === data) return;
  applying = true;
  try {
    // Keep the fetch time: the banner's "last synced" reads it.
    qc.setQueryData(key, next, { updatedAt });
  } finally {
    applying = false;
  }
}

function overlayAll(qc: QueryClient) {
  for (const q of qc.getQueryCache().getAll()) {
    overlayQuery(qc, q.queryKey, q.state.data, q.state.dataUpdatedAt);
  }
}

/**
 * Keeps pending edits on screen: whenever a query gets data (a restored
 * cache, a refetch on reconnect before the queue is sent), they're laid
 * over it again. Also sends the queue when the connection comes back.
 */
export function installOfflineQueue(qc: QueryClient): () => void {
  client = qc;
  const unsubscribe = qc.getQueryCache().subscribe((event) => {
    if (applying || queue.length === 0) return;
    if (event.type !== "updated" || event.action.type !== "success") return;
    const q = event.query;
    overlayQuery(qc, q.queryKey, q.state.data, q.state.dataUpdatedAt);
  });
  const onOnline = () => void flushOfflineEdits(qc);
  const onVisible = () => {
    if (document.visibilityState === "visible") void flushOfflineEdits(qc);
  };
  window.addEventListener("online", onOnline);
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    unsubscribe();
    window.removeEventListener("online", onOnline);
    document.removeEventListener("visibilitychange", onVisible);
  };
}

/** Lays the queue over the cache restored from disk, then sends it if online. */
export function resumeOfflineQueue(qc: QueryClient) {
  overlayAll(qc);
  void flushOfflineEdits(qc);
}

// --- Reading the cache ----------------------------------------------------

function iso(value: Date | string): string {
  return new Date(value).toISOString();
}

function findCachedBlock(qc: QueryClient, id: string): TimeBlock | undefined {
  for (const [, data] of qc.getQueriesData<TimeBlock[]>({ queryKey: ["timeBlocks", "list"] })) {
    const hit = Array.isArray(data) ? data.find((b) => b.id === id) : undefined;
    if (hit) return hit;
  }
  return qc.getQueryData<TimeBlock>(["timeBlocks", "detail", id]);
}

export function findCachedTask(qc: QueryClient, id: string): Task | undefined {
  const detail = qc.getQueryData<Task>(["tasks", "detail", id]);
  if (detail) return detail;
  for (const [, data] of qc.getQueriesData<Task[]>({ queryKey: ["tasks", "list"] })) {
    const hit = Array.isArray(data) ? data.find((t) => t.id === id) : undefined;
    if (hit) return hit;
  }
  return undefined;
}

function findCachedEvent(qc: QueryClient, id: string): CalendarEvent | undefined {
  for (const [, data] of qc.getQueriesData<CalendarEvent[]>({ queryKey: ["calendars", "events"] })) {
    const hit = Array.isArray(data) ? data.find((e) => e.id === id) : undefined;
    if (hit) return hit;
  }
  return undefined;
}

function serverStamp(updatedAt: Date | string | undefined | null): string | null {
  return updatedAt ? iso(updatedAt) : null;
}

function snapshot(block: TimeBlock, changes: Partial<BlockSnapshot>): BlockSnapshot {
  return {
    ...(JSON.parse(JSON.stringify(block)) as BlockSnapshot),
    ...changes,
  };
}

/** The base of an edit to a block made offline is null: nothing to compare. */
function blockBase(block: TimeBlock | undefined, id: string): string | null {
  return isTempId(id) ? null : serverStamp(block?.updatedAt);
}

// --- Queueing edits (called by the mutation hooks) ------------------------

/** A block moved offline. Returns the block as it now shows. */
export function queueBlockMove(qc: QueryClient, id: string, startTime: Date | string, endTime: Date | string): TimeBlock {
  const cached = findCachedBlock(qc, id);
  if (!cached) throw new OfflineSaveError();
  const date = format(new Date(startTime), "yyyy-MM-dd");
  const block = snapshot(cached, { startTime: iso(startTime), endTime: iso(endTime), date });
  queueEdit({
    kind: "block.update",
    id,
    data: { startTime: iso(startTime), endTime: iso(endTime), date },
    base: blockBase(cached, id),
    block,
  });
  return block as unknown as TimeBlock;
}

/** A block resized by a handle offline; replay runs the server's cascade. */
export function queueBlockResize(qc: QueryClient, id: string, startTime: Date, endTime: Date) {
  const cached = findCachedBlock(qc, id);
  if (!cached) throw new OfflineSaveError();
  queueEdit({
    kind: "block.resize",
    id,
    data: { startTime: iso(startTime), endTime: iso(endTime) },
    base: blockBase(cached, id),
    block: snapshot(cached, { startTime: iso(startTime), endTime: iso(endTime) }),
  });
}

export function queueBlockConfirm(qc: QueryClient, id: string) {
  const cached = findCachedBlock(qc, id);
  if (!cached) throw new OfflineSaveError();
  queueEdit({ kind: "block.confirm", id, base: blockBase(cached, id), block: snapshot(cached, { isDraft: false }) });
}

export function queueBlockDelete(qc: QueryClient, id: string) {
  const cached = findCachedBlock(qc, id);
  queueEdit({ kind: "block.delete", id, base: blockBase(cached, id) });
}

let tempSeq = 0;

/** A block placed offline, under a temporary id until the server makes it. */
export function queueBlockCreate(
  input: {
    taskId?: string;
    title: string;
    startTime: Date | string;
    endTime: Date | string;
    color?: string;
    notes?: string;
    isDraft?: boolean;
    replacesBlockId?: string | null;
  }
): TimeBlock {
  const id = `${TEMP_ID_PREFIX}${Date.now().toString(36)}-${(tempSeq++).toString(36)}`;
  const now = new Date().toISOString();
  const startTime = iso(input.startTime);
  const endTime = iso(input.endTime);
  const block: BlockSnapshot = {
    id,
    userId: "",
    taskId: input.taskId ?? null,
    title: input.title,
    date: format(new Date(input.startTime), "yyyy-MM-dd"),
    startTime,
    endTime,
    color: input.color ?? null,
    notes: input.notes ?? null,
    isDraft: !!input.isDraft,
    calendarId: null,
    externalEventId: null,
    replacesBlockId: input.replacesBlockId ?? null,
    startedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  queueEdit({
    kind: "block.create",
    id,
    data: {
      title: input.title,
      startTime,
      endTime,
      ...(input.taskId ? { taskId: input.taskId } : {}),
      ...(input.color ? { color: input.color } : {}),
      ...(input.notes ? { notes: input.notes } : {}),
      ...(input.isDraft ? { isDraft: true } : {}),
      ...(input.replacesBlockId ? { replacesBlockId: input.replacesBlockId } : {}),
    },
    block,
  });
  return block as unknown as TimeBlock;
}

/**
 * A task ticked (or unticked) offline. Call after the hook's optimistic
 * update; `base` is the task's `updatedAt`, which that update keeps.
 */
export function queueTaskComplete(qc: QueryClient, id: string, completed: boolean): Task {
  const cached = findCachedTask(qc, id);
  const completedAt = completed ? new Date().toISOString() : null;
  queueEdit({ kind: "task.complete", id, completed, completedAt, base: serverStamp(cached?.updatedAt) });
  return { ...(cached as Task), id, completedAt: completedAt as unknown as Date | null };
}

export function queueTaskMove(qc: QueryClient, id: string, targetDate: string | null): Task {
  const cached = findCachedTask(qc, id);
  queueEdit({ kind: "task.move", id, targetDate, base: serverStamp(cached?.updatedAt) });
  return { ...(cached as Task), id, scheduledDate: targetDate };
}

/** A calendar event moved or resized offline. */
export function queueEventTimes(
  qc: QueryClient,
  id: string,
  patch: { startTime: Date; endTime: Date; timezone?: string | null }
): CalendarEvent {
  const cached = findCachedEvent(qc, id);
  queueEdit({
    kind: "event.update",
    id,
    patch: {
      startTime: iso(patch.startTime),
      endTime: iso(patch.endTime),
      ...(patch.timezone !== undefined ? { timezone: patch.timezone } : {}),
    },
    base: serverStamp(cached?.updatedAt),
  });
  return { ...(cached as CalendarEvent), id, startTime: iso(patch.startTime), endTime: iso(patch.endTime) };
}

// --- Sending the queue ----------------------------------------------------

type Outcome = { result: "sent"; realId?: string } | { result: "dropped" } | { result: "retry" };

/** Writes the same task change an online tick does (see `useCompleteTask`). */
export async function completeTaskWrite(id: string, completed: boolean): Promise<Task> {
  const api = getApi();
  if (!completed) return api.tasks.uncomplete(id);
  const completedTask = await api.tasks.complete(id);
  const today = format(new Date(), "yyyy-MM-dd");
  if (completedTask.scheduledDate && completedTask.scheduledDate !== today) {
    return api.tasks.update(id, { scheduledDate: today });
  }
  return completedTask;
}

async function findServerEvent(id: string, around: string): Promise<CalendarEvent | null> {
  const day = 24 * 60 * 60 * 1000;
  const at = new Date(around).getTime();
  const res = await getApiClient().get<{ data: CalendarEvent[] }>("calendar-events", {
    searchParams: {
      from: new Date(at - 2 * day).toISOString(),
      to: new Date(at + 2 * day).toISOString(),
    },
  });
  return res.data.find((e) => e.id === id) ?? null;
}

async function replay(op: OfflineOp, touched: Set<string>): Promise<Outcome> {
  const api = getApi();
  /** "dropped" when the item is gone or changed on the server since the edit began. */
  const lost = (key: string, serverUpdatedAt: Date | string | null | undefined, base: string | null) =>
    isConflict({ base, serverUpdatedAt, touchedByReplay: touched.has(key) });

  switch (op.kind) {
    case "block.create": {
      const created = await createTimeBlockWithMirror({
        ...op.data,
        startTime: new Date(op.data.startTime),
        endTime: new Date(op.data.endTime),
      });
      touched.add(`block:${created.id}`);
      return { result: "sent", realId: created.id };
    }
    case "block.update":
    case "block.resize":
    case "block.confirm":
    case "block.delete": {
      const key = `block:${op.id}`;
      const server = await api.timeBlocks.get(op.id);
      if (lost(key, server.updatedAt, op.base)) return { result: "dropped" };
      if (op.kind === "block.update") {
        await updateTimeBlockWithMirror(op.id, {
          startTime: new Date(op.data.startTime),
          endTime: new Date(op.data.endTime),
          date: op.data.date,
        });
      } else if (op.kind === "block.resize") {
        const shifted = await api.timeBlocks.cascadeResize(op.id, {
          startTime: new Date(op.data.startTime),
          endTime: new Date(op.data.endTime),
        });
        for (const b of shifted) touched.add(`block:${b.id}`);
      } else if (op.kind === "block.confirm") {
        // As `mirrorConfirmed` does after an online confirm.
        const row = await api.metacognition.confirmDraft(op.id);
        if (!row.isDraft && (!row.externalEventId || row.replacedBlockId)) {
          void mirrorSync(row as MirrorBlock);
        }
      } else {
        await deleteTimeBlockWithMirror(op.id);
      }
      touched.add(key);
      return { result: "sent" };
    }
    case "task.complete":
    case "task.move": {
      const key = `task:${op.id}`;
      const server = await api.tasks.get(op.id);
      if (lost(key, server.updatedAt, op.base)) return { result: "dropped" };
      if (op.kind === "task.complete") await completeTaskWrite(op.id, op.completed);
      else await api.tasks.update(op.id, { scheduledDate: op.targetDate });
      touched.add(key);
      return { result: "sent" };
    }
    case "event.update": {
      const key = `event:${op.id}`;
      const server = await findServerEvent(op.id, op.patch.startTime);
      if (!server || lost(key, server.updatedAt, op.base)) return { result: "dropped" };
      await getApiClient().patch(`calendar-events/${op.id}`, op.patch);
      touched.add(key);
      return { result: "sent" };
    }
  }
}

/** A failed replay: try again later (no connection, server down) or give up on it. */
function failure(err: unknown): Outcome {
  if (err instanceof OfflineSaveError || err instanceof TypeError) return { result: "retry" };
  if (isApiError(err) && (err.status === 0 || err.status >= 500)) return { result: "retry" };
  return { result: "dropped" };
}

let flushing: Promise<void> | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Sends the queue in order. Each edit is checked against the server first
 * (`isConflict`); lost and failed ones are dropped and counted in one
 * `반영하지 못한 수정 N개` toast at the end.
 */
export function flushOfflineEdits(qc: QueryClient): Promise<void> {
  if (flushing) return flushing;
  if (!isOnline() || queue.length === 0) return Promise.resolve();
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
  flushing = (async () => {
    const touched = new Set<string>();
    let dropped = 0;
    let retry = false;
    while (queue.length > 0 && isOnline()) {
      const op = queue[0]!;
      let outcome: Outcome;
      try {
        outcome = await replay(op, touched);
      } catch (err) {
        outcome = failure(err);
      }
      if (outcome.result === "retry") {
        retry = true;
        break;
      }
      if (outcome.result === "dropped") dropped++;
      // Edits queued while this one was in flight may have folded into it.
      let rest = queue[0] === op ? queue.slice(1) : queue;
      if (outcome.result === "sent" && outcome.realId) {
        const realId = outcome.realId;
        const folded = rest[0];
        if (folded && folded !== op && folded.kind === "block.create" && folded.id === op.id) {
          // Changed again mid-send: now it exists, send it as a move.
          rest = [
            {
              kind: "block.update",
              id: op.id,
              data: { startTime: folded.data.startTime, endTime: folded.data.endTime, date: folded.block.date },
              base: null,
              block: folded.block,
            },
            ...rest.slice(1),
          ];
        }
        rest = replaceId(rest, op.id, realId);
      }
      save(rest);
    }
    await qc.invalidateQueries();
    if (dropped > 0) {
      toast({
        variant: "destructive",
        title: `반영하지 못한 수정 ${dropped}개`,
        description: "다른 곳에서 먼저 바뀌었거나 이미 삭제된 항목이라 서버 내용을 그대로 뒀어요.",
      });
    }
    // `navigator.onLine` can say online with no way out (and then no
    // "online" event comes): keep trying, less and less often.
    if (retry && isOnline()) {
      retryTimer = setTimeout(() => void flushOfflineEdits(qc), retryMs);
      retryMs = Math.min(retryMs * 2, RETRY_MAX_MS);
    } else {
      retryMs = RETRY_MIN_MS;
    }
  })().finally(() => {
    flushing = null;
  });
  return flushing;
}

/** Test hook: start from an empty queue. */
export function resetOfflineQueueForTests() {
  queue = [];
  listeners.clear();
  client = null;
}
