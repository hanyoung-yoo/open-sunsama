import { describe, expect, it } from "vitest";
import { selectTaskCalendarId, type CalendarChoice } from "./task-calendar";

const cal = (id: string, over: Partial<CalendarChoice> = {}): CalendarChoice => ({
  id,
  isEnabled: true,
  isReadOnly: false,
  defaultChannelId: null,
  ...over,
});

describe("selectTaskCalendarId", () => {
  it("uses the calendar linked to the task's channel", () => {
    const calendars = [cal("a"), cal("b", { defaultChannelId: "ch1" })];
    expect(selectTaskCalendarId({ taskChannelId: "ch1", calendars, defaultCalendarId: "a" })).toBe("b");
  });
  it("falls back to the settings default when no calendar is linked", () => {
    const calendars = [cal("a"), cal("b", { defaultChannelId: "ch2" })];
    expect(selectTaskCalendarId({ taskChannelId: "ch1", calendars, defaultCalendarId: "a" })).toBe("a");
  });
  it("skips read-only and disabled linked calendars", () => {
    const calendars = [
      cal("ro", { defaultChannelId: "ch1", isReadOnly: true }),
      cal("off", { defaultChannelId: "ch1", isEnabled: false }),
    ];
    expect(selectTaskCalendarId({ taskChannelId: "ch1", calendars, defaultCalendarId: "d" })).toBe("d");
  });
  it("uses only the default for a task without a channel or a block without a task", () => {
    const calendars = [cal("b", { defaultChannelId: "ch1" })];
    expect(selectTaskCalendarId({ taskChannelId: null, calendars, defaultCalendarId: "d" })).toBe("d");
    expect(selectTaskCalendarId({ taskChannelId: undefined, calendars, defaultCalendarId: "d" })).toBe("d");
  });
  it("returns null when nothing applies", () => {
    expect(selectTaskCalendarId({ taskChannelId: "ch1", calendars: [], defaultCalendarId: null })).toBeNull();
    expect(selectTaskCalendarId({ taskChannelId: "ch1", calendars: [], defaultCalendarId: undefined })).toBeNull();
  });
});
