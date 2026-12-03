import { describe, expect, it } from "vitest";
import { withoutMirroredEvents } from "./mirror-events";

const events = [{ id: "e1" }, { id: "e2" }, { id: "e3" }];

describe("withoutMirroredEvents", () => {
  it("drops the events a block mirrors", () => {
    expect(
      withoutMirroredEvents(events, [{ externalEventId: "e2" }, { externalEventId: null }])
    ).toEqual([{ id: "e1" }, { id: "e3" }]);
  });

  it("keeps the same array when nothing is mirrored", () => {
    expect(withoutMirroredEvents(events, [{}, { externalEventId: null }])).toBe(events);
    expect(withoutMirroredEvents(events, [{ externalEventId: "elsewhere" }])).toBe(events);
  });

  // The owner's 옷 디자인 case: block 20:00–20:30 KST, mirror event at the
  // same start but a stale 21:00 end, and a second row for the same
  // provider event that no block points at.
  const block = {
    externalEventId: "f6affec5",
    calendarId: "cal-google",
    title: "옷 디자인",
    startTime: new Date("2026-12-04T11:00:00Z"),
    isDraft: false,
  };
  const mirror = {
    id: "f6affec5",
    calendarId: "cal-google",
    title: "옷 디자인",
    startTime: "2026-12-04T11:00:00.000Z",
  };
  const duplicateRow = { ...mirror, id: "dup-row" };
  const meeting = { ...mirror, id: "meeting", title: "회의" };

  it("drops a second row of the block's event: same calendar, title and start", () => {
    expect(withoutMirroredEvents([mirror, duplicateRow, meeting], [block])).toEqual([meeting]);
  });

  it("keeps a same-titled event in another calendar", () => {
    const other = { ...duplicateRow, calendarId: "cal-work" };
    expect(withoutMirroredEvents([mirror, other], [block])).toEqual([other]);
  });

  it("keeps a same-titled event at another time", () => {
    const later = { ...duplicateRow, startTime: "2026-12-04T12:00:00.000Z" };
    expect(withoutMirroredEvents([later], [block])).toEqual([later]);
  });

  it("never matches a draft by title: drafts aren't mirrored", () => {
    const draft = { ...block, externalEventId: "x", isDraft: true };
    expect(withoutMirroredEvents([duplicateRow], [draft])).toEqual([duplicateRow]);
  });

  // The view's block list can cover a different span than its events (the
  // day view lists one date, its events come from a wider range). The hook
  // passes both lists; any block that owns the event hides it.
  it("hides the event when only the wider range's list has the block", () => {
    const dayViewBlocks = [{ externalEventId: null }];
    const rangeBlocks = [block];
    expect(
      withoutMirroredEvents([mirror, meeting], [...rangeBlocks, ...dayViewBlocks])
    ).toEqual([meeting]);
  });
});
