import { describe, expect, it, vi } from "vitest";
import { assertTaskRefsOwned } from "./ownership.js";
import { createMockDb } from "../test-utils/mock-db.js";

const U = "b1593d7c-102c-49df-8fa8-5e5fc70abe03";
const ID = "8d796a75-0c5f-47b3-8eb9-792663fbbdba";

describe("assertTaskRefsOwned", () => {
  it("does nothing when no references are given", async () => {
    const { db } = createMockDb();
    await assertTaskRefsOwned(db as never, U, { channelId: null });
    expect(db.select).not.toHaveBeenCalled();
  });

  it("rejects a channel that is not the caller's", async () => {
    const { db, state } = createMockDb();
    state.results = [[]];
    await expect(assertTaskRefsOwned(db as never, U, { channelId: ID })).rejects.toThrow(
      /channelId/
    );
  });

  it("checks each reference separately", async () => {
    const { db, state } = createMockDb();
    state.results = [[{ id: ID }], [{ id: ID }], []];
    await expect(
      assertTaskRefsOwned(db as never, U, {
        channelId: ID,
        backlogFolderId: ID,
        objectiveId: ID,
      })
    ).rejects.toThrow(/objectiveId/);
    expect(vi.mocked(db.select)).toHaveBeenCalledTimes(3);
  });
});
