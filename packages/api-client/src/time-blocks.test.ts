import { describe, expect, it } from "vitest";
import { transformTimeBlock, transformTimeBlockWithTask, type RawTimeBlock } from "./time-blocks.js";

const raw: RawTimeBlock = {
  id: "b1",
  userId: "u1",
  taskId: "t1",
  title: "기획서",
  description: "메모",
  date: "2026-12-03",
  startTime: "09:30",
  endTime: "10:15",
  durationMins: 45,
  color: null,
  position: 0,
  calendarId: "cal-1",
  externalEventId: "event-1",
  isDraft: false,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-02T00:00:00.000Z",
};

describe("transformTimeBlock", () => {
  it("keeps the fields the calendar mirror needs", () => {
    const block = transformTimeBlock(raw);
    expect(block.date).toBe("2026-12-03");
    expect(block.calendarId).toBe("cal-1");
    expect(block.externalEventId).toBe("event-1");
    expect(block.notes).toBe("메모");
    expect([block.startTime.getHours(), block.startTime.getMinutes()]).toEqual([9, 30]);
    expect([block.endTime.getHours(), block.endTime.getMinutes()]).toEqual([10, 15]);
  });

  it("defaults the mirror fields to null when the API omits them", () => {
    const { calendarId: _c, externalEventId: _e, ...bare } = raw;
    const block = transformTimeBlock(bare);
    expect(block.calendarId).toBeNull();
    expect(block.externalEventId).toBeNull();
  });

  it("keeps them on blocks that carry their task", () => {
    const block = transformTimeBlockWithTask({ ...raw, task: { id: "t1" } });
    expect(block.date).toBe("2026-12-03");
    expect(block.externalEventId).toBe("event-1");
  });

  it("keeps the re-plan link and the start time", () => {
    const block = transformTimeBlock({
      ...raw,
      isDraft: true,
      replacesBlockId: "b0",
      startedAt: "2026-12-03T00:31:00.000Z",
    });
    expect(block.isDraft).toBe(true);
    expect(block.replacesBlockId).toBe("b0");
    expect(block.startedAt?.toISOString()).toBe("2026-12-03T00:31:00.000Z");
    const bare = transformTimeBlock(raw);
    expect(bare.replacesBlockId).toBeNull();
    expect(bare.startedAt).toBeNull();
  });
});
