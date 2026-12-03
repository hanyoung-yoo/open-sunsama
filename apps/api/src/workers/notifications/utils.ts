/**
 * Pure helpers for the push notification workers: minute windows in a user's
 * timezone and the Korean notification copy. No I/O so they are easy to test.
 */
import { toZonedTime } from "date-fns-tz";
import { format, addMinutes } from "date-fns";
import type { PushNotificationPayload } from "../../lib/web-push.js";

/** A wall-clock minute in a user's timezone, as stored on time blocks. */
export interface LocalMinute {
  /** yyyy-MM-dd */
  date: string;
  /** HH:mm */
  time: string;
}

/**
 * Wall-clock minutes for the instants `now + offsetMins` and one minute
 * earlier, in `timezone`. The extra minute covers a missed scheduler tick;
 * singleton keys on the send jobs keep that from notifying twice. Offsetting
 * the instant (not the wall clock) keeps DST changes and midnight correct.
 */
export function minuteWindow(
  now: Date,
  timezone: string,
  offsetMins: number
): LocalMinute[] {
  return [0, 1].map((lookback) => {
    const zoned = toZonedTime(addMinutes(now, offsetMins - lookback), timezone);
    return { date: format(zoned, "yyyy-MM-dd"), time: format(zoned, "HH:mm") };
  });
}

/** True when it is 09:00 or 09:01 (one tick of slack) in the timezone. */
export function isMorningDigestTime(now: Date, timezone: string): boolean {
  const zoned = toZonedTime(now, timezone);
  return zoned.getHours() === 9 && zoned.getMinutes() <= 1;
}

/** Local yyyy-MM-dd for `now` in the timezone. */
export function localDate(now: Date, timezone: string): string {
  return format(toZonedTime(now, timezone), "yyyy-MM-dd");
}

const ICON = "/android-chrome-192x192.png";
const BADGE = "/favicon-32x32.png";

/** Deep link into the app; the app opens `task` in the task modal. */
function taskUrl(taskId: string | null | undefined): string {
  return taskId ? `/app?task=${taskId}` : "/app";
}

/** Deep link that opens the "5분만 시작할까요?" prompt for the task. */
export function startFiveUrl(taskId: string | null | undefined): string {
  return taskId ? `/app?task=${taskId}&start5=1` : "/app";
}

/** "일단 작년 파일만 여세요": the first step, or a five-minute offer. */
export function startNudgeLine(firstStep: string | null | undefined): string {
  const step = firstStep?.trim();
  if (!step) return "5분만 해 볼까요?";
  return step.startsWith("일단") ? step : `일단 ${step}`;
}

export function buildStartReminder(input: {
  blockId: string;
  taskId: string | null;
  title: string;
  startTime: string;
  endTime: string;
  reminderTiming: number;
  firstStep?: string | null;
}): PushNotificationPayload {
  const { reminderTiming: mins } = input;
  const lead =
    mins >= 60 && mins % 60 === 0 ? `${mins / 60}시간` : `${mins}분`;
  return {
    title: `${lead} 후 시작`,
    body: `${input.startTime} ${input.title} — ${startNudgeLine(input.firstStep)}`,
    icon: ICON,
    badge: BADGE,
    tag: `task-start-${input.blockId}`,
    data: {
      type: "task-start",
      taskId: input.taskId,
      timeBlockId: input.blockId,
      url: startFiveUrl(input.taskId),
    },
  };
}

/** Five minutes after "5분만" started: keep going or stop here? */
export function buildFiveMinuteCheck(input: {
  taskId: string;
  title: string;
}): PushNotificationPayload {
  return {
    title: "5분 지났어요",
    body: `${input.title} — 계속할까요, 여기까지 할까요?`,
    icon: ICON,
    badge: BADGE,
    tag: `five-minute-${input.taskId}`,
    requireInteraction: true,
    data: {
      type: "five-minute-check",
      taskId: input.taskId,
      url: `/app?task=${input.taskId}&five=check`,
    },
  };
}

export function buildEndReminder(input: {
  blockId: string;
  taskId: string;
  title: string;
}): PushNotificationPayload {
  return {
    title: "끝났나요?",
    body: `${input.title} — 완료 체크 또는 이월하세요`,
    icon: ICON,
    badge: BADGE,
    tag: `task-end-${input.blockId}`,
    // No `actions`: iPhone PWAs ignore them, and the service worker cannot
    // call the API without the page's token. A tap opens the task instead.
    data: {
      type: "task-end",
      taskId: input.taskId,
      timeBlockId: input.blockId,
      url: taskUrl(input.taskId),
    },
  };
}

/** The block began 5+ minutes ago and its timer is still off. */
export function buildStartNudge(input: {
  blockId: string;
  taskId: string;
  title: string;
  firstStep?: string | null;
}): PushNotificationPayload {
  const step = input.firstStep?.trim();
  return {
    title: "아직 시작 전이에요. 5분만 할까요?",
    body: step ? `${input.title} — ${startNudgeLine(step)}` : input.title,
    icon: ICON,
    badge: BADGE,
    tag: `task-start-${input.blockId}`,
    data: {
      type: "start-nudge",
      taskId: input.taskId,
      timeBlockId: input.blockId,
      url: startFiveUrl(input.taskId),
    },
  };
}

/** Five minutes before a running block ends. */
export function buildTransitionAlert(input: {
  blockId: string;
  taskId: string;
  title: string;
}): PushNotificationPayload {
  return {
    title: "5분 남았어요. 마무리하세요",
    body: input.title,
    icon: ICON,
    badge: BADGE,
    tag: `task-transition-${input.blockId}`,
    data: {
      type: "transition",
      taskId: input.taskId,
      timeBlockId: input.blockId,
      url: taskUrl(input.taskId),
    },
  };
}

/** The timer ran past the block end and the next plan is pushed back. */
export function buildOverrunAlert(input: {
  blockId: string;
  taskId: string;
  title: string;
  nextTitle: string;
}): PushNotificationPayload {
  return {
    title: `다음 일정 '${input.nextTitle}'이 밀려요`,
    body: `${input.title} 타이머가 아직 돌고 있어요`,
    icon: ICON,
    badge: BADGE,
    // Same tag as "끝났나요?": one end-of-block notification at a time.
    tag: `task-end-${input.blockId}`,
    data: {
      type: "overrun",
      taskId: input.taskId,
      timeBlockId: input.blockId,
      url: taskUrl(input.taskId),
    },
  };
}

export interface StaleCounts {
  /** Distinct tasks matching either rule. */
  total: number;
  /** Backlog tasks untouched for 7+ days. */
  backlog: number;
  /** Tasks rolled over 3+ times. */
  rolled: number;
}

export function buildStaleDigest(counts: StaleCounts): PushNotificationPayload {
  const parts: string[] = [];
  if (counts.backlog > 0) parts.push(`백로그 7일+ ${counts.backlog}개`);
  if (counts.rolled > 0) parts.push(`3회 이월 ${counts.rolled}개`);
  return {
    title: `정리할 할 일 ${counts.total}개`,
    body: parts.join(" · "),
    icon: ICON,
    badge: BADGE,
    tag: "stale-tasks",
    data: { type: "stale-tasks", url: "/app/tasks" },
  };
}

/** Days without edits before a backlog task counts as stale. */
export const STALE_BACKLOG_DAYS = 7;
/** Rollovers before a task is suggested for "Won't do". */
export const STALE_ROLLOVER_COUNT = 3;
