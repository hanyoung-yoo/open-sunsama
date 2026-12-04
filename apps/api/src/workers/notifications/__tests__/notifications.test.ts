/**
 * Tests for the push notification checks: minute windows and timezones,
 * message copy, recipient filtering (email vs push, toggles), dedupe keys and
 * the stale-task rules. The database is a scripted fake: each awaited query
 * resolves to the next queued result and the where() clause is captured.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";

const state = vi.hoisted(() => ({
  results: [] as unknown[][],
  wheres: [] as unknown[],
  push: [] as Array<{ payload: any; key: string }>,
  emails: [] as Array<{ name: string; data: any; opts: any }>,
}));

vi.mock("@open-sunsama/database", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  const chain = (): any => {
    const proxy: any = new Proxy(() => {}, {
      get(_t, prop) {
        if (prop === "then") {
          const rows = state.results.shift() ?? [];
          return (res: (v: unknown) => void) => res(rows);
        }
        if (prop === "where") {
          return (w: unknown) => {
            state.wheres.push(w);
            return proxy;
          };
        }
        return () => proxy;
      },
    });
    return proxy;
  };
  return { ...actual, getDb: () => ({ select: chain, update: chain }) };
});

vi.mock("../../../lib/pgboss.js", () => ({
  JOBS: {
    SEND_TASK_REMINDER: "send-task-reminder",
    SEND_PUSH: "send-push",
  },
  getPgBoss: async () => ({
    send: async (name: string, data: any, opts: any) => {
      state.emails.push({ name, data, opts });
    },
  }),
}));

vi.mock("../send-push.js", () => ({
  enqueuePush: async (payload: any, key: string) => {
    state.push.push({ payload, key });
  },
}));

import {
  minuteWindow,
  isMorningDigestTime,
  buildStartReminder,
  buildFiveMinuteCheck,
  buildStartNudge,
  buildTransitionAlert,
  buildOverrunAlert,
  startNudgeLine,
  buildEndReminder,
  buildStaleDigest,
} from "../utils.js";
import { processTaskReminderCheck } from "../../email/task-reminder.js";
import { processTaskEndCheck } from "../end-check.js";
import { processBlockCheck } from "../block-check.js";
import { processStaleTaskCheck } from "../stale-check.js";

const job = {} as any;
const dialect = new PgDialect();
const whereSql = (i: number) => dialect.sqlToQuery(state.wheres[i] as any);

beforeEach(() => {
  state.results = [];
  state.wheres = [];
  state.push = [];
  state.emails = [];
  delete process.env.EMAIL_WORKERS_ENABLED;
});
afterEach(() => vi.useRealTimers());

describe("minuteWindow", () => {
  it("returns the target minute and the one before, in the user's timezone", () => {
    // 05:50 UTC = 14:50 in Seoul; 15 minutes ahead is 15:05.
    const now = new Date("2026-12-03T05:50:20Z");
    expect(minuteWindow(now, "Asia/Seoul", 15)).toEqual([
      { date: "2026-12-03", time: "15:05" },
      { date: "2026-12-03", time: "15:04" },
    ]);
  });

  it("rolls the date when the window crosses local midnight", () => {
    // 23:50 in Seoul + 10 min = 00:00 next day; previous minute is 23:59.
    const now = new Date("2026-12-03T14:50:00Z");
    expect(minuteWindow(now, "Asia/Seoul", 10)).toEqual([
      { date: "2026-12-04", time: "00:00" },
      { date: "2026-12-03", time: "23:59" },
    ]);
  });

  it("uses the user's timezone, not the server's", () => {
    const now = new Date("2026-12-03T05:00:00Z");
    expect(minuteWindow(now, "America/New_York", 0)[0]).toEqual({
      date: "2026-12-03",
      time: "00:00",
    });
  });
});

describe("isMorningDigestTime", () => {
  it("is true at 09:00 and 09:01 local, false otherwise", () => {
    expect(isMorningDigestTime(new Date("2026-12-03T00:00:30Z"), "Asia/Seoul")).toBe(true);
    expect(isMorningDigestTime(new Date("2026-12-03T00:01:30Z"), "Asia/Seoul")).toBe(true);
    expect(isMorningDigestTime(new Date("2026-12-03T00:02:00Z"), "Asia/Seoul")).toBe(false);
    expect(isMorningDigestTime(new Date("2026-12-02T23:59:00Z"), "Asia/Seoul")).toBe(false);
    // 00:00 UTC is not 09:00 in New York
    expect(isMorningDigestTime(new Date("2026-12-03T00:00:00Z"), "America/New_York")).toBe(false);
  });
});

describe("message copy", () => {
  it("start reminder", () => {
    const p = buildStartReminder({
      blockId: "b1",
      taskId: "t1",
      title: "기획서 작성",
      startTime: "14:00",
      endTime: "14:30",
      reminderTiming: 15,
    });
    expect(p.title).toBe("15분 후 시작");
    expect(p.body).toBe("14:00 기획서 작성 — 5분만 해 볼까요?");
    expect(p.data?.url).toBe("/app?task=t1&start5=1");
    expect(buildStartReminder({ blockId: "b", taskId: null, title: "x", startTime: "09:00", endTime: "10:00", reminderTiming: 60 }).title).toBe("1시간 후 시작");
    expect(buildStartReminder({ blockId: "b", taskId: null, title: "x", startTime: "09:00", endTime: "10:00", reminderTiming: 5 }).data?.url).toBe("/app");
  });

  it("start reminder leads with the first step", () => {
    const p = buildStartReminder({
      blockId: "b1",
      taskId: "t1",
      title: "투자 보고서",
      startTime: "10:00",
      endTime: "11:00",
      reminderTiming: 15,
      firstStep: "작년 파일만 여세요",
    });
    expect(p.body).toBe("10:00 투자 보고서 — 일단 작년 파일만 여세요");
    expect(startNudgeLine("일단 메일함 열기")).toBe("일단 메일함 열기");
    expect(startNudgeLine("  ")).toBe("5분만 해 볼까요?");
  });

  it("start nudge, transition and overrun copy", () => {
    const nudge = buildStartNudge({ blockId: "b1", taskId: "t1", title: "투자 보고서", firstStep: "작년 파일 열기" });
    expect(nudge.title).toBe("아직 시작 전이에요. 5분만 할까요?");
    expect(nudge.body).toBe("투자 보고서 — 일단 작년 파일 열기");
    expect(nudge.data?.url).toBe("/app?task=t1&start5=1");
    expect(buildTransitionAlert({ blockId: "b1", taskId: "t1", title: "x" }).title).toBe("5분 남았어요. 마무리하세요");
    const over = buildOverrunAlert({ blockId: "b1", taskId: "t1", title: "기획서", nextTitle: "주간 회의" });
    expect(over.title).toBe("다음 일정 '주간 회의'이 밀려요");
    expect(over.tag).toBe("task-end-b1");
  });

  it("five-minute check opens the keep-going question", () => {
    const p = buildFiveMinuteCheck({ taskId: "t1", title: "기획서" });
    expect(p.title).toBe("5분 지났어요");
    expect(p.data?.url).toBe("/app?task=t1&five=check");
    expect(p.tag).toBe("five-minute-t1");
  });

  it("end reminder has no actions and opens the task", () => {
    const p = buildEndReminder({ blockId: "b1", taskId: "t1", title: "기획서 작성" });
    expect(p.title).toBe("끝났나요?");
    expect(p.body).toBe("기획서 작성 — 완료 체크 또는 이월하세요");
    expect(p.actions).toBeUndefined();
    expect(p.data?.url).toBe("/app?task=t1");
  });

  it("stale digest omits empty categories", () => {
    const both = buildStaleDigest({ total: 5, backlog: 3, rolled: 2 });
    expect(both.title).toBe("정리할 할 일 5개");
    expect(both.body).toBe("백로그 7일+ 3개 · 3회 이월 2개");
    expect(buildStaleDigest({ total: 2, backlog: 0, rolled: 2 }).body).toBe("3회 이월 2개");
  });
});

describe("processTaskReminderCheck", () => {
  const block = {
    id: "b1",
    taskId: "t1",
    title: "블록",
    taskTitle: "기획서 작성",
    date: "2026-12-03",
    startTime: "14:00",
    endTime: "14:30",
  };
  const user = (over: object) => ({
    userId: "u1",
    timezone: "Asia/Seoul",
    reminderTiming: 15,
    emailEnabled: false,
    pushEnabled: true,
    ...over,
  });

  it("pushes without email when only push is enabled (no mail provider needed)", async () => {
    state.results = [[user({})], [block]];
    await processTaskReminderCheck(job);
    expect(state.emails).toHaveLength(0);
    expect(state.push).toHaveLength(1);
    expect(state.push[0]!.key).toBe("push-start-b1-2026-12-03");
    expect(state.push[0]!.payload.notification.title).toBe("15분 후 시작");
    expect(state.push[0]!.payload.notification.body).toBe("14:00 기획서 작성 — 5분만 해 볼까요?");
  });

  it("sends email only to email users and both to users with both", async () => {
    state.results = [
      [user({ emailEnabled: true, pushEnabled: false })],
      [block],
    ];
    await processTaskReminderCheck(job);
    expect(state.push).toHaveLength(0);
    expect(state.emails).toHaveLength(1);
    expect(state.emails[0]!.opts.singletonKey).toBe("task-reminder-b1-2026-12-03");

    state.push = [];
    state.emails = [];
    state.results = [[user({ emailEnabled: true })], [block]];
    await processTaskReminderCheck(job);
    expect(state.push).toHaveLength(1);
    expect(state.emails).toHaveLength(1);
  });

  it("skips the email queue when email workers are disabled but still pushes", async () => {
    process.env.EMAIL_WORKERS_ENABLED = "false";
    state.results = [[user({ emailEnabled: true })], [block]];
    await processTaskReminderCheck(job);
    expect(state.emails).toHaveLength(0);
    expect(state.push).toHaveLength(1);
  });

  it("does nothing when no user qualifies", async () => {
    state.results = [[]];
    await processTaskReminderCheck(job);
    expect(state.push).toHaveLength(0);
    expect(state.wheres).toHaveLength(1);
  });

  it("filters recipients on the reminder toggle and email-or-push", async () => {
    state.results = [[]];
    await processTaskReminderCheck(job);
    const q = whereSql(0);
    expect(q.sql).toContain('"task_reminders_enabled"');
    expect(q.sql).toContain('"email_notifications_enabled"');
    expect(q.sql).toContain('"push_notifications_enabled"');
    expect(q.sql).toMatch(/ or /);
  });

  it("queries the user-local start minutes and excludes completed tasks", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-03T04:44:10Z")); // 13:44 Seoul
    state.results = [[user({})], []];
    await processTaskReminderCheck(job);
    const q = whereSql(1);
    expect(q.params).toEqual(
      expect.arrayContaining(["u1", "2026-12-03", "13:59", "13:58"])
    );
    expect(q.sql).toContain('"completed_at" is null');
  });

  it("skips draft blocks and won't-do tasks", async () => {
    state.results = [[user({})], []];
    await processTaskReminderCheck(job);
    const q = whereSql(1);
    expect(q.sql).toMatch(/"time_blocks"\."is_draft" = \$\d+/);
    expect(q.params).toContain(false);
    expect(q.sql).toContain('"wont_do_at" is null');
  });
});

describe("processTaskEndCheck", () => {
  it("queues one push per ended block with a per-end-time dedupe key", async () => {
    state.results = [
      [{ userId: "u1", timezone: "Asia/Seoul" }],
      [{ id: "b1", taskId: "t1", taskTitle: "기획서 작성", date: "2026-12-03", endTime: "14:30" }],
    ];
    await processTaskEndCheck(job);
    expect(state.push).toHaveLength(1);
    expect(state.push[0]!.key).toBe("push-end-b1-2026-12-03-14:30");
    expect(state.push[0]!.payload.notification.title).toBe("끝났나요?");
  });

  describe("with a running timer", () => {
    const running = new Date("2026-12-03T04:00:00Z");
    const ended = { taskId: "t1", taskTitle: "기획서", date: "2026-12-03", endTime: "14:30", overrunNotifiedAt: null };
    const prefs = (overrunAlertsEnabled: boolean) => [{ userId: "u1", timezone: "Asia/Seoul", overrunAlertsEnabled }];
    // dayIntervals: enabled calendars (none), then the day's blocks.
    const nextBlock = { id: "b9", title: "주간 회의", startTime: "15:00", endTime: "16:00", isDraft: false, externalEventId: null };
    const sentTo = () => state.push.map((p) => p.payload.notification.data.timeBlockId);
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-12-03T05:30:05Z")); // 14:30 Seoul
    });
    afterEach(() => vi.useRealTimers());

    it("leaves the block to the overrun warning when a next plan is pushed back", async () => {
      state.results = [
        prefs(true),
        [{ id: "b1", ...ended, timerStartedAt: running }, { id: "b2", ...ended, timerStartedAt: null }],
        [],
        [nextBlock],
      ];
      await processTaskEndCheck(job);
      expect(sentTo()).toEqual(["b2"]);
    });

    it("still asks '끝났나요?' when nothing is planned next (no overrun warning can go out)", async () => {
      state.results = [
        prefs(true),
        [{ id: "b1", ...ended, timerStartedAt: running }],
        [],
        [{ ...nextBlock, startTime: "16:00", endTime: "17:00" }], // beyond the next-plan window
      ];
      await processTaskEndCheck(job);
      expect(sentTo()).toEqual(["b1"]);
      expect(state.push[0]!.payload.notification.title).toBe("끝났나요?");
    });

    it("still asks when overrun warnings are off", async () => {
      state.results = [prefs(false), [{ id: "b1", ...ended, timerStartedAt: running }]];
      await processTaskEndCheck(job);
      expect(sentTo()).toEqual(["b1"]);
    });

    it("still asks when the overrun warning was already used for this block", async () => {
      state.results = [
        prefs(true),
        [{ id: "b1", ...ended, timerStartedAt: running, overrunNotifiedAt: new Date("2026-12-03T05:00:00Z") }],
      ];
      await processTaskEndCheck(job);
      expect(sentTo()).toEqual(["b1"]);
    });

    it("still asks for a block ending just before midnight (the overrun check never sees it)", async () => {
      vi.setSystemTime(new Date("2026-12-03T14:59:05Z")); // 23:59 Seoul
      state.results = [
        prefs(true),
        [{ id: "b1", ...ended, endTime: "23:59", timerStartedAt: running }],
        [],
        [{ ...nextBlock, startTime: "23:59", endTime: "23:59" }],
      ];
      await processTaskEndCheck(job);
      expect(sentTo()).toEqual(["b1"]);
    });
  });

  it("only selects push users with the end toggle on", async () => {
    state.results = [[]];
    await processTaskEndCheck(job);
    const q = whereSql(0);
    expect(q.sql).toContain('"push_notifications_enabled"');
    expect(q.sql).toContain('"task_end_reminders_enabled"');
    expect(state.push).toHaveLength(0);
  });

  it("matches the current local minute, requires a task and skips completed ones", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-03T05:30:05Z")); // 14:30 Seoul
    state.results = [[{ userId: "u1", timezone: "Asia/Seoul" }], []];
    await processTaskEndCheck(job);
    const q = whereSql(1);
    expect(q.params).toContain("14:30");
    expect(q.params).toContain("2026-12-03");
    expect(q.sql).toContain('"completed_at" is null');
  });

  it("skips draft blocks and won't-do tasks", async () => {
    state.results = [[{ userId: "u1", timezone: "Asia/Seoul" }], []];
    await processTaskEndCheck(job);
    const q = whereSql(1);
    expect(q.sql).toMatch(/"time_blocks"\."is_draft" = \$\d+/);
    expect(q.params).toContain(false);
    expect(q.sql).toContain('"wont_do_at" is null');
  });
});

describe("processBlockCheck end fallback", () => {
  // 13:30-14:30 Seoul; the timer ran past the end and stopped before 14:32.
  const prefs = [{
    userId: "u1", timezone: "Asia/Seoul", startNudgesEnabled: true, transitionAlertsEnabled: true,
    overrunAlertsEnabled: true, taskEndRemindersEnabled: true,
  }];
  const block = {
    id: "b1", date: "2026-12-03", startTime: "13:30", endTime: "14:30",
    startedAt: new Date("2026-12-03T04:30:00Z"), startNudgedAt: null, transitionNotifiedAt: null,
    overrunNotifiedAt: null, taskId: "t1", taskTitle: "기획서", firstStep: null,
    completedAt: null, wontDoAt: null, timerStartedAt: null,
  };
  const nextBlock = { id: "b9", title: "주간 회의", startTime: "15:00", endTime: "16:00", isDraft: false, externalEventId: null };
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-03T05:32:05Z")); // 14:32 Seoul
  });

  it("asks '끝났나요?' once, with the end check's key, when the timer stopped within 2 minutes", async () => {
    // recipients, blocks, calendars, day blocks, a session past the end, the claim
    state.results = [prefs, [block], [], [nextBlock], [{ id: "s1" }], [{ id: "b1" }]];
    await processBlockCheck(job);
    expect(state.push).toHaveLength(1);
    expect(state.push[0]!.key).toBe("push-end-b1-2026-12-03-14:30");
    expect(state.push[0]!.payload.notification.title).toBe("끝났나요?");
  });

  it("stays quiet when the timer was not running at the end (the end check already asked)", async () => {
    state.results = [prefs, [block], [], [nextBlock], []];
    await processBlockCheck(job);
    expect(state.push).toHaveLength(0);
  });

  it("stays quiet when nothing was planned next (the end check already asked)", async () => {
    state.results = [prefs, [block], [], [{ ...nextBlock, startTime: "16:00", endTime: "17:00" }]];
    await processBlockCheck(job);
    expect(state.push).toHaveLength(0);
  });

  it("stays quiet when another run already claimed the block", async () => {
    state.results = [prefs, [block], [], [nextBlock], [{ id: "s1" }], []];
    await processBlockCheck(job);
    expect(state.push).toHaveLength(0);
  });
});

describe("processStaleTaskCheck", () => {
  const recipient = { userId: "u1", timezone: "Asia/Seoul" };

  it("sends one digest at 09:00 local with the counts", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-03T00:00:20Z")); // 09:00 Seoul
    state.results = [[recipient], [{ total: 5, backlog: 3, rolled: 2 }]];
    await processStaleTaskCheck(job);
    expect(state.push).toHaveLength(1);
    expect(state.push[0]!.key).toBe("push-stale-u1-2026-12-03");
    expect(state.push[0]!.payload.notification.title).toBe("정리할 할 일 5개");
    expect(state.push[0]!.payload.notification.body).toBe("백로그 7일+ 3개 · 3회 이월 2개");
  });

  it("does nothing outside 09:00 local and does not query tasks", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-03T00:30:00Z")); // 09:30 Seoul
    state.results = [[recipient]];
    await processStaleTaskCheck(job);
    expect(state.push).toHaveLength(0);
    expect(state.wheres).toHaveLength(1);
  });

  it("sends nothing when there is nothing stale", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-03T00:00:20Z"));
    state.results = [[recipient], [{ total: 0, backlog: 0, rolled: 0 }]];
    await processStaleTaskCheck(job);
    expect(state.push).toHaveLength(0);
  });

  it("filters on the toggle, 7-day idle backlog and 3 rollovers", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-03T00:00:20Z"));
    state.results = [[recipient], [{ total: 0, backlog: 0, rolled: 0 }]];
    await processStaleTaskCheck(job);
    expect(whereSql(0).sql).toContain('"stale_task_alerts_enabled"');
    const q = whereSql(1);
    expect(q.sql).toContain('"completed_at" is null');
    expect(q.sql).toContain('"scheduled_date" is null');
    expect(q.sql).toContain('"series_id" is null');
    expect(q.sql).toContain('"rollover_count" >=');
    expect(q.params).toContain(3);
    const cutoff = q.params.find((p) => typeof p === "string" && /^\d{4}-\d\d-\d\dT/.test(p as string)) as string | undefined;
    expect(new Date(cutoff ?? 0).toISOString().slice(0, 10)).toBe("2026-11-26");
  });
});
