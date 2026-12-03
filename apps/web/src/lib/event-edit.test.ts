import { describe, expect, it } from "vitest";
import { resizedRange } from "./block-edit";
import {
  duplicateEventTimes,
  eventEditTools,
  eventSelectionId,
  eventTimePatch,
  selectedEventId,
} from "./event-edit";

const plain = { isAllDay: false, recurringEventId: null, recurrenceRule: null };
const recurring = { ...plain, recurringEventId: "series-1" };

describe("eventEditTools", () => {
  it("an editable calendar's event gets handles, duplicate and delete", () => {
    expect(eventEditTools({ readOnly: false, provider: "google", event: plain })).toEqual({
      edit: true,
      duplicate: true,
      remove: true,
    });
  });

  it("a read-only calendar's event gets the detail only", () => {
    expect(eventEditTools({ readOnly: true, provider: "google", event: plain })).toEqual({
      edit: false,
      duplicate: false,
      remove: false,
    });
  });

  it("an all-day event gets the detail only", () => {
    expect(
      eventEditTools({ readOnly: false, event: { ...plain, isAllDay: true } }).edit
    ).toBe(false);
  });

  it("a repeating Google event edits the one occurrence", () => {
    expect(eventEditTools({ readOnly: false, provider: "google", event: recurring }).edit).toBe(
      true
    );
  });

  it("a repeating iCloud event goes through the detail sheet's series notice", () => {
    expect(eventEditTools({ readOnly: false, provider: "icloud", event: recurring })).toEqual({
      edit: false,
      duplicate: false,
      remove: false,
    });
    expect(eventEditTools({ readOnly: false, provider: "icloud", event: plain }).edit).toBe(true);
  });
});

describe("event selection ids", () => {
  it("round-trips and ignores block ids", () => {
    expect(selectedEventId(eventSelectionId("abc"))).toBe("abc");
    expect(selectedEventId("block-uuid")).toBeNull();
    expect(selectedEventId(null)).toBeNull();
  });
});

describe("resizing an event with its handles", () => {
  // 엄마아빠 점심 12:00–13:00, dragged as the touch drag computes it.
  const startMin = 12 * 60;
  const endMin = 13 * 60;

  it("the bottom-left handle moves the end, snapped to 15 minutes", () => {
    expect(resizedRange({ startMin, endMin, edge: "end", deltaMinutes: 38 })).toEqual({
      startMin,
      endMin: 13 * 60 + 45,
    });
  });

  it("the top-right handle moves the start and keeps 15 minutes", () => {
    expect(resizedRange({ startMin, endMin, edge: "start", deltaMinutes: 90 })).toEqual({
      startMin: 12 * 60 + 45,
      endMin,
    });
  });

  it("saves the new instants with the device's time zone", () => {
    const start = new Date(2026, 11, 6, 12, 0);
    const end = new Date(2026, 11, 6, 13, 45);
    expect(eventTimePatch(start, end, "Asia/Seoul")).toEqual({
      startTime: start,
      endTime: end,
      timezone: "Asia/Seoul",
    });
  });
});

describe("duplicateEventTimes", () => {
  it("puts the copy in the first free time after the event", () => {
    const event = { startTime: new Date(2026, 11, 6, 16, 0), endTime: new Date(2026, 11, 6, 18, 0) };
    const busy = [{ startTime: new Date(2026, 11, 6, 18, 0), endTime: new Date(2026, 11, 6, 18, 30) }];
    expect(duplicateEventTimes(event, busy)).toEqual({
      startTime: new Date(2026, 11, 6, 18, 30),
      endTime: new Date(2026, 11, 6, 20, 30),
    });
  });

  it("is null when the day has no room left", () => {
    const event = { startTime: new Date(2026, 11, 6, 21, 0), endTime: new Date(2026, 11, 6, 23, 0) };
    expect(duplicateEventTimes(event, [])).toBeNull();
  });
});
