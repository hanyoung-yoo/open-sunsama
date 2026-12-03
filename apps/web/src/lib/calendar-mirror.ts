import type { TimeBlock } from "@open-sunsama/types";
import { getApi, getApiClient } from "@/lib/api";
import { fetchCalendars } from "@/hooks/useCalendars";
import { getTaskCalendarId, selectTaskCalendarId } from "@/lib/task-calendar";

/** What the API returns for a block: a date plus HH:MM strings (the shared TimeBlock type lags behind). */
export type MirrorBlock = Pick<TimeBlock, "id" | "title" | "calendarId" | "externalEventId"> & {
  taskId?: string | null;
  /** Drafts stay off the calendar until confirmed. */
  isDraft?: boolean;
  date: string | Date;
  startTime: string | Date;
  endTime: string | Date;
};

/** A block's local date + HH:MM as real instants, in the browser's time zone. */
export function blockInterval(block: Pick<MirrorBlock, "date" | "startTime" | "endTime">): { start: Date; end: Date } {
  const day = typeof block.date === "string" ? block.date.slice(0, 10) : block.date.toISOString().slice(0, 10);
  const at = (t: string | Date) => {
    const hhmm = typeof t === "string" ? t.slice(-5) : `${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}`;
    const [y, m, d] = day.split("-").map(Number);
    const [h, min] = hhmm.split(":").map(Number);
    return new Date(y!, m! - 1, d!, h, min);
  };
  return { start: at(block.startTime), end: at(block.endTime) };
}

/**
 * Keeps a calendar event in step with a timebox. The block always saves
 * first; a failure here never blocks it, the event just isn't updated.
 */
export async function mirrorCreate(block: MirrorBlock, calendarId: string): Promise<void> {
  try {
    const { start, end } = blockInterval(block);
    const res = await getApiClient().post<{ data: { id: string } }>("calendar-events", {
      calendarId,
      title: block.title,
      startTime: start.toISOString(),
      endTime: end.toISOString(),
    });
    await getApi().timeBlocks.update(block.id, { calendarId, externalEventId: res.data.id });
  } catch {
    // Read-only or out-of-sync calendars land here; the timebox still exists.
  }
}

export async function mirrorUpdate(block: MirrorBlock): Promise<void> {
  if (!block.externalEventId) return;
  try {
    const { start, end } = blockInterval(block);
    await getApiClient().patch(`calendar-events/${block.externalEventId}`, {
      title: block.title,
      startTime: start.toISOString(),
      endTime: end.toISOString(),
    });
  } catch {
    // See mirrorCreate.
  }
}

export async function mirrorDelete(externalEventId: string | null | undefined): Promise<void> {
  if (!externalEventId) return;
  try {
    await getApiClient().delete(`calendar-events/${externalEventId}`);
  } catch {
    // See mirrorCreate.
  }
}

/**
 * The calendar a block belongs in: the one linked to its task's channel, else
 * the default from settings, else null. Lookups that fail fall back to the
 * default, so the timebox never depends on them.
 */
export async function resolveBlockCalendarId(taskId: string | null | undefined): Promise<string | null> {
  const fallback = getTaskCalendarId();
  if (!taskId) return fallback;
  try {
    const [task, calendars] = await Promise.all([getApi().tasks.get(taskId), fetchCalendars()]);
    return selectTaskCalendarId({ taskChannelId: task.channelId, calendars, defaultCalendarId: fallback });
  } catch {
    return fallback;
  }
}

/** Draft blocks are proposals: they are never written to an external calendar. */
export function shouldMirror(block: Pick<MirrorBlock, "isDraft">): boolean {
  return !block.isDraft;
}

/**
 * Brings a block's event in line with its current task: creates it when the
 * block has none yet, moves it (delete + recreate) when the task's channel now
 * points at another calendar, and otherwise just updates it.
 */
export async function mirrorSync(block: MirrorBlock): Promise<void> {
  if (!shouldMirror(block)) return;
  const target = await resolveBlockCalendarId(block.taskId);
  if (!block.externalEventId) {
    if (target) await mirrorCreate(block, target);
    return;
  }
  if (target && block.calendarId !== target) {
    await mirrorDelete(block.externalEventId);
    await mirrorCreate({ ...block, externalEventId: null }, target);
    return;
  }
  await mirrorUpdate(block);
}

/** After a task's channel changes, re-home the events of its timeboxes. */
export async function resyncTaskBlocks(taskId: string): Promise<void> {
  try {
    const blocks = await getApi().timeBlocks.list({ taskId });
    for (const block of blocks) {
      if (block.externalEventId) await mirrorSync(block as unknown as MirrorBlock);
    }
  } catch {
    // See mirrorCreate.
  }
}
