import { describe, expect, it, vi } from "vitest";
import { replanHint } from "./draft-block";
import { mirrorConfirmed } from "@/hooks/useMetacognition";
import type { RawTimeBlockRow } from "@open-sunsama/types";

describe("replanHint", () => {
  const original = { id: "old", startTime: new Date("2026-12-04T10:00:00"), endTime: new Date("2026-12-04T11:00:00") };
  it("names the block a re-plan draft moves", () => {
    expect(replanHint({ replacesBlockId: "old" }, [original])).toBe("10:00–11:00 블록을 여기로 옮겨요");
    expect(replanHint({ replacesBlockId: "gone" }, [original])).toBe("기존 블록을 대체해요");
    expect(replanHint({ replacesBlockId: null }, [original])).toBeNull();
  });
});

describe("mirrorConfirmed", () => {
  const row = (over: Partial<RawTimeBlockRow>): RawTimeBlockRow => ({
    id: "b", userId: "u", taskId: null, title: "x", date: "2026-12-04", startTime: "10:00", endTime: "11:00",
    calendarId: null, externalEventId: null, isDraft: false, ...over,
  });
  it("writes new blocks and moves the event a re-plan took over", () => {
    const sync = vi.fn(async (_b: { id: string }) => undefined);
    mirrorConfirmed(
      [
        row({ id: "new" }),
        row({ id: "moved", externalEventId: "ev", replacedBlockId: "old" }),
        row({ id: "already", externalEventId: "ev2" }),
        row({ id: "draft", isDraft: true }),
      ],
      sync
    );
    expect(sync.mock.calls.map(([b]) => b.id)).toEqual(["new", "moved"]);
  });
});
