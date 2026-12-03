import { describe, expect, it } from "vitest";
import { blockProgress, formatMinutesKo, minutesUntilNext } from "./block-progress";

const t = (hm: string) => new Date(`2026-12-04T${hm}:00`);

describe("blockProgress", () => {
  it("is null outside the block", () => {
    expect(blockProgress(t("10:00"), t("11:00"), t("09:59"))).toBeNull();
    expect(blockProgress(t("10:00"), t("11:00"), t("11:00"))).toBeNull();
  });
  it("reports the share gone and the minutes left", () => {
    expect(blockProgress(t("10:00"), t("11:00"), t("10:37"))).toEqual({ elapsed: 37 / 60, remainingMins: 23 });
    expect(blockProgress(t("10:00"), t("11:00"), new Date(t("10:59").getTime() + 50_000))?.remainingMins).toBe(1);
  });
});

describe("minutesUntilNext", () => {
  const items = [
    { id: "self", startTime: t("10:00") },
    { id: "lunch", startTime: t("12:00") },
    { id: "meeting", startTime: t("11:18") },
  ];
  it("counts down to the first item after the block ends", () => {
    expect(minutesUntilNext(items, t("11:00"), t("10:37"), "self")).toBe(41);
  });
  it("is null when nothing follows that day", () => {
    expect(minutesUntilNext(items, t("12:30"), t("10:37"))).toBeNull();
  });
});

describe("formatMinutesKo", () => {
  it("uses hours past sixty minutes", () => {
    expect(formatMinutesKo(23)).toBe("23분");
    expect(formatMinutesKo(60)).toBe("1시간");
    expect(formatMinutesKo(75)).toBe("1시간 15분");
  });
});
