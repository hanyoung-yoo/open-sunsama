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
});
