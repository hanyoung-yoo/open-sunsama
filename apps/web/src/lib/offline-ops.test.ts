import { describe, expect, it } from "vitest";
import {
  enqueue,
  isConflict,
  isTempId,
  overlayBlocks,
  overlayEvents,
  overlayTasks,
  replaceId,
  type BlockSnapshot,
  type OfflineOp,
} from "./offline-ops";

const block = (id: string, date: string, start: string, end: string): BlockSnapshot => ({
  id,
  date,
  title: id,
  startTime: `${date}T${start}:00.000Z`,
  endTime: `${date}T${end}:00.000Z`,
});

const move = (id: string, date: string, start: string, end: string, base: string | null): OfflineOp => ({
  kind: "block.update",
  id,
  data: { startTime: `${date}T${start}:00.000Z`, endTime: `${date}T${end}:00.000Z`, date },
  base,
  block: block(id, date, start, end),
});

describe("enqueue", () => {
  it("folds repeated moves of a block into the last, keeping the first base", () => {
    let q = enqueue([], move("b1", "2026-12-04", "09:00", "10:00", "2026-12-01T00:00:00Z"));
    q = enqueue(q, { kind: "task.move", id: "t1", targetDate: "2026-12-05", base: null });
    q = enqueue(q, move("b1", "2026-12-05", "11:00", "12:00", "2026-12-02T00:00:00Z"));
    expect(q).toHaveLength(2);
    expect(q[0]).toMatchObject({
      kind: "block.update",
      id: "b1",
      data: { date: "2026-12-05", startTime: "2026-12-05T11:00:00.000Z" },
      base: "2026-12-01T00:00:00Z",
    });
    expect(q[1]!.kind).toBe("task.move");
  });

  it("folds changes to a block made offline into its create", () => {
    const create: OfflineOp = {
      kind: "block.create",
      id: "offline-1",
      data: { title: "옷 디자인", startTime: "2026-12-04T11:00:00.000Z", endTime: "2026-12-04T11:30:00.000Z" },
      block: block("offline-1", "2026-12-04", "11:00", "11:30"),
    };
    let q = enqueue([], create);
    q = enqueue(q, move("offline-1", "2026-12-04", "12:00", "13:00", null));
    expect(q).toEqual([
      {
        ...create,
        data: { ...create.data, startTime: "2026-12-04T12:00:00.000Z", endTime: "2026-12-04T13:00:00.000Z" },
        block: block("offline-1", "2026-12-04", "12:00", "13:00"),
      },
    ]);
  });

  it("deleting a block made offline leaves nothing to send", () => {
    let q = enqueue([], {
      kind: "block.create",
      id: "offline-1",
      data: { title: "x", startTime: "a", endTime: "b" },
      block: block("offline-1", "2026-12-04", "11:00", "11:30"),
    });
    q = enqueue(q, { kind: "block.delete", id: "offline-1", base: null });
    expect(q).toEqual([]);
  });

  it("deleting a block drops its pending changes and keeps their base", () => {
    let q = enqueue([], move("b1", "2026-12-04", "09:00", "10:00", "2026-12-01T00:00:00Z"));
    q = enqueue(q, { kind: "block.confirm", id: "b1", base: "2026-12-01T00:00:00Z", block: block("b1", "2026-12-04", "09:00", "10:00") });
    q = enqueue(q, { kind: "block.delete", id: "b1", base: "2026-12-03T00:00:00Z" });
    expect(q).toEqual([{ kind: "block.delete", id: "b1", base: "2026-12-01T00:00:00Z" }]);
  });

  it("keeps the last tick of a task and merges event changes", () => {
    let q = enqueue([], { kind: "task.complete", id: "t1", completed: true, completedAt: "x", base: "b0" });
    q = enqueue(q, { kind: "task.complete", id: "t1", completed: false, completedAt: null, base: "b1" });
    q = enqueue(q, { kind: "event.update", id: "e1", patch: { startTime: "s1", endTime: "e1", timezone: "Asia/Seoul" }, base: "c0" });
    q = enqueue(q, { kind: "event.update", id: "e1", patch: { startTime: "s2", endTime: "e2" }, base: "c1" });
    expect(q).toEqual([
      { kind: "task.complete", id: "t1", completed: false, completedAt: null, base: "b0" },
      { kind: "event.update", id: "e1", patch: { startTime: "s2", endTime: "e2", timezone: "Asia/Seoul" }, base: "c0" },
    ]);
  });
});

describe("replaceId", () => {
  it("rewrites later edits of a block made offline to its real id", () => {
    const q: OfflineOp[] = [
      { kind: "block.confirm", id: "offline-1", base: null, block: block("offline-1", "2026-12-04", "11:00", "12:00") },
      { kind: "task.move", id: "offline-1-task", targetDate: null, base: null },
      move("b2", "2026-12-04", "09:00", "10:00", null),
    ];
    const out = replaceId(q, "offline-1", "real-1");
    expect(out[0]).toMatchObject({ id: "real-1", block: { id: "real-1" } });
    expect(out[1]).toBe(q[1]);
    expect(out[2]).toBe(q[2]);
    expect(isTempId("offline-1")).toBe(true);
    expect(isTempId("real-1")).toBe(false);
  });
});

describe("isConflict", () => {
  const base = "2026-12-04T10:00:00.000Z";
  it("the server changed the item after the offline edit began", () => {
    expect(isConflict({ base, serverUpdatedAt: "2026-12-04T10:05:00.000Z", touchedByReplay: false })).toBe(true);
  });
  it("not when the server still has the state the edit started from", () => {
    expect(isConflict({ base, serverUpdatedAt: base, touchedByReplay: false })).toBe(false);
    expect(isConflict({ base, serverUpdatedAt: new Date(base), touchedByReplay: false })).toBe(false);
  });
  it("not when this replay changed it, or nothing is known", () => {
    expect(isConflict({ base, serverUpdatedAt: "2026-12-04T11:00:00.000Z", touchedByReplay: true })).toBe(false);
    expect(isConflict({ base: null, serverUpdatedAt: "2026-12-04T11:00:00.000Z", touchedByReplay: false })).toBe(false);
  });
});

describe("overlays", () => {
  const b1 = block("b1", "2026-12-04", "09:00", "10:00");
  const b2 = block("b2", "2026-12-04", "13:00", "14:00");

  it("moves a block between day lists and patches range lists", () => {
    const q = [move("b1", "2026-12-05", "11:00", "12:00", null)];
    expect(overlayBlocks([b1, b2], { date: "2026-12-04" }, q)).toEqual([b2]);
    expect(overlayBlocks([], { date: "2026-12-05" }, q)).toEqual([q[0]!.kind === "block.update" && q[0]!.block]);
    expect(overlayBlocks([b1, b2], { from: "2026-12-04", to: "2026-12-06", limit: 500 }, q)[0]).toMatchObject({
      id: "b1",
      startTime: "2026-12-05T11:00:00.000Z",
    });
  });

  it("adds a block made offline, hides a deleted one, and is stable once applied", () => {
    const q: OfflineOp[] = [
      { kind: "block.create", id: "offline-1", data: { title: "x", startTime: "a", endTime: "b" }, block: block("offline-1", "2026-12-04", "15:00", "16:00") },
      { kind: "block.delete", id: "b2", base: null },
    ];
    const once = overlayBlocks([b1, b2], { date: "2026-12-04" }, q);
    expect(once.map((b) => b.id)).toEqual(["b1", "offline-1"]);
    expect(overlayBlocks(once, { date: "2026-12-04" }, q)).toBe(once);
    const untouched = [b1];
    expect(overlayBlocks(untouched, { date: "2026-12-04" }, [])).toBe(untouched);
  });

  it("treats Date and ISO times as the same value", () => {
    const live = { ...b1, startTime: new Date(b1.startTime), endTime: new Date(b1.endTime) };
    expect(overlayBlocks([live], { date: "2026-12-04" }, [move("b1", "2026-12-04", "09:00", "10:00", null)])).toEqual([live]);
  });

  it("applies ticks, moves and event changes", () => {
    const tasks = [{ id: "t1", completedAt: null, scheduledDate: "2026-12-04" }];
    const q: OfflineOp[] = [
      { kind: "task.complete", id: "t1", completed: true, completedAt: "2026-12-04T12:00:00.000Z", base: null },
      { kind: "event.update", id: "e1", patch: { startTime: "s", endTime: "e" }, base: null },
    ];
    expect(overlayTasks(tasks, q)[0]).toMatchObject({ completedAt: "2026-12-04T12:00:00.000Z" });
    const events = [{ id: "e1", startTime: "x", endTime: "y" }, { id: "e2", startTime: "x", endTime: "y" }];
    const shown = overlayEvents(events, q);
    expect(shown[0]).toMatchObject({ startTime: "s", endTime: "e" });
    expect(shown[1]).toBe(events[1]);
    expect(overlayEvents(shown, q)).toBe(shown);
  });
});
