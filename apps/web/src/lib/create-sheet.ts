import { differenceInMinutes, format } from "date-fns";
import type { Channel, CreateTaskInput } from "@open-sunsama/types";

/**
 * Pure rules for the mobile "새로 만들기" sheet (이벤트 | 할 일), opened by a
 * long-press drag on the timeline or the + button. The UI lives in
 * `components/mobile/mobile-create-sheet.tsx`.
 */

export type CreateKind = "event" | "task";

export type RepeatOption = "none" | "daily" | "weekly" | "monthly" | "yearly";

export const REPEAT_OPTIONS: { value: RepeatOption; label: string }[] = [
  { value: "none", label: "안 함" },
  { value: "daily", label: "매일" },
  { value: "weekly", label: "매주" },
  { value: "monthly", label: "매월" },
  { value: "yearly", label: "매년" },
];

/** The RRULE body the API takes (`FREQ=WEEKLY`), or null for no repeat. */
export function repeatRule(option: RepeatOption): string | null {
  switch (option) {
    case "daily":
      return "FREQ=DAILY";
    case "weekly":
      return "FREQ=WEEKLY";
    case "monthly":
      return "FREQ=MONTHLY";
    case "yearly":
      return "FREQ=YEARLY";
    default:
      return null;
  }
}

/** Local date + "HH:mm" → Date; null when either part is malformed. */
export function combineDateTime(date: string, time: string): Date | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!d || !t) return null;
  const result = new Date(
    Number(d[1]),
    Number(d[2]) - 1,
    Number(d[3]),
    Number(t[1]),
    Number(t[2])
  );
  return Number.isNaN(result.getTime()) ? null : result;
}

export interface CreateFormTimes {
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  allDay: boolean;
}

export type CreateRangeResult =
  | { ok: true; start: Date; end: Date }
  | { ok: false; error: string };

/**
 * The form's times as a range. All-day: local start day through end day,
 * inclusive (end may equal start). Timed: end must be after start.
 */
export function formRange(f: CreateFormTimes): CreateRangeResult {
  if (f.allDay) {
    const start = combineDateTime(f.startDate, "00:00");
    const end = combineDateTime(f.endDate, "00:00");
    if (!start || !end) return { ok: false, error: "날짜를 확인하세요" };
    if (end < start) {
      return { ok: false, error: "종료 날짜가 시작 날짜보다 빠를 수 없어요" };
    }
    return { ok: true, start, end };
  }
  const start = combineDateTime(f.startDate, f.startTime);
  const end = combineDateTime(f.endDate, f.endTime);
  if (!start || !end) return { ok: false, error: "시작과 종료 시간을 확인하세요" };
  if (end <= start) {
    return { ok: false, error: "종료 시간이 시작 시간보다 늦어야 해요" };
  }
  return { ok: true, start, end };
}

/**
 * All-day times as the calendar API wants them: UTC midnight of the first
 * day to UTC midnight after the last (exclusive end), as EventForm sends.
 */
export function allDayEventTimes(start: Date, end: Date): { start: Date; end: Date } {
  return {
    start: new Date(Date.UTC(start.getFullYear(), start.getMonth(), start.getDate())),
    end: new Date(Date.UTC(end.getFullYear(), end.getMonth(), end.getDate() + 1)),
  };
}

/** What saving a 할 일 creates: the task, and a confirmed block unless all-day. */
export interface TaskCreatePlan {
  task: CreateTaskInput;
  block: { startTime: Date; endTime: Date } | null;
}

export function taskCreatePlan(p: {
  title: string;
  start: Date;
  end: Date;
  allDay: boolean;
  channelId: string | null;
}): TaskCreatePlan {
  const minutes = differenceInMinutes(p.end, p.start);
  const task: CreateTaskInput = {
    title: p.title.trim(),
    scheduledDate: format(p.start, "yyyy-MM-dd"),
    ...(p.channelId ? { channelId: p.channelId } : {}),
    ...(!p.allDay && minutes > 0
      ? { estimatedMins: Math.min(minutes, 1440) }
      : {}),
  };
  return {
    task,
    block: p.allDay ? null : { startTime: p.start, endTime: p.end },
  };
}

/** The channel a new 할 일 starts in: 일반, else the first open one. */
export function defaultChannelId(
  channels: ReadonlyArray<Pick<Channel, "id" | "name" | "archived" | "position">>
): string | null {
  const open = channels.filter((c) => !c.archived);
  const general = open.find((c) => c.name === "일반");
  if (general) return general.id;
  const first = [...open].sort((a, b) => a.position - b.position)[0];
  return first?.id ?? null;
}

/** The form's initial fields for a range (a dragged block or the + default). */
export function initialFormTimes(start: Date, end: Date): CreateFormTimes {
  return {
    startDate: format(start, "yyyy-MM-dd"),
    startTime: format(start, "HH:mm"),
    // A block that ends at midnight ends on its own day, at 24:00 → 00:00
    // of the next; the date field follows so the range stays valid.
    endDate: format(end, "yyyy-MM-dd"),
    endTime: format(end, "HH:mm"),
    allDay: false,
  };
}

/**
 * When the start moves, the end moves with it and keeps the duration
 * (Apple Calendar does the same). Returns the new end fields.
 */
export function shiftEndWithStart(
  prev: CreateFormTimes,
  nextStartDate: string,
  nextStartTime: string
): { endDate: string; endTime: string } {
  const oldStart = combineDateTime(prev.startDate, prev.allDay ? "00:00" : prev.startTime);
  const oldEnd = combineDateTime(prev.endDate, prev.allDay ? "00:00" : prev.endTime);
  const newStart = combineDateTime(nextStartDate, prev.allDay ? "00:00" : nextStartTime);
  if (!oldStart || !oldEnd || !newStart) {
    return { endDate: prev.endDate, endTime: prev.endTime };
  }
  const end = new Date(newStart.getTime() + (oldEnd.getTime() - oldStart.getTime()));
  return {
    endDate: format(end, "yyyy-MM-dd"),
    endTime: prev.allDay ? prev.endTime : format(end, "HH:mm"),
  };
}
