import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_HOUR_HEIGHT,
  calculateMovePreview,
  calculateResizePreview,
  calculateTaskDropPreview,
  calculateTimeFromY,
  calculateYFromTime,
  snapMinutesFromY,
} from "./calendar-dnd-utils";
import {
  MAX_HOUR_HEIGHT,
  MIN_HOUR_HEIGHT,
  anchoredScrollTop,
  clampHourHeight,
  getHourHeight,
  hourLabelStep,
  setHourHeight,
  shouldShowHourLabel,
  wheelPinchScale,
} from "./calendar-zoom";
import type { TimeBlock } from "@open-sunsama/types";

const day = new Date(2026, 5, 10);
const block = (sh: number, sm: number, eh: number, em: number) =>
  ({
    id: "b",
    startTime: new Date(2026, 5, 10, sh, sm),
    endTime: new Date(2026, 5, 10, eh, em),
  }) as unknown as TimeBlock;

describe("hour height geometry", () => {
  it.each([24, 48, 64, 160])("Y <-> time round-trips at %ipx/h", (h) => {
    const t = new Date(2026, 5, 10, 14, 30);
    const y = calculateYFromTime(t, h);
    expect(y).toBeCloseTo(14.5 * h);
    const back = calculateTimeFromY(y, day, h);
    expect(back.getHours()).toBe(14);
    expect(back.getMinutes()).toBe(30);
  });

  it("task drop snaps to 15 minutes and sizes by duration", () => {
    const h = 24; // 1px = 2.5min
    const p = calculateTaskDropPreview(10.4 * h, day, 30, h);
    expect(p.startTime.getHours()).toBe(10);
    expect(p.startTime.getMinutes()).toBe(30);
    expect(p.height).toBeCloseTo(12);
    expect(p.top).toBeCloseTo(10.5 * h);
  });

  it("move preview: same pixel delta means more time when zoomed out", () => {
    const b = block(9, 0, 10, 0);
    const zoomedIn = calculateMovePreview(48, b, day, 96);
    const zoomedOut = calculateMovePreview(48, b, day, 24);
    expect(zoomedIn.startTime.getHours()).toBe(9);
    expect(zoomedIn.startTime.getMinutes()).toBe(30);
    expect(zoomedOut.startTime.getHours()).toBe(11);
    expect(zoomedOut.height).toBeCloseTo(24);
  });

  it("move preview clamps inside the day", () => {
    const p = calculateMovePreview(10_000, block(9, 0, 10, 0), day, 24);
    expect(p.startTime.getHours()).toBe(23);
    expect(p.endTime.getDate()).toBe(11);
  });

  it("resize keeps 15 minute minimum height scaled to zoom", () => {
    const p = calculateResizePreview(-20, block(9, 0, 10, 0), "bottom", day, 24);
    expect(p.endTime.getMinutes()).toBe(15);
    expect(p.height).toBeCloseTo(6);
  });

  it("snapMinutesFromY snaps and clamps", () => {
    expect(snapMinutesFromY(-5, 48)).toBe(0);
    expect(snapMinutesFromY(48 * 2 + 13, 48)).toBe(2 * 60 + 15);
    expect(snapMinutesFromY(48 * 30, 48)).toBe(24 * 60);
    expect(snapMinutesFromY(24 * 3.1, 24)).toBe(180);
  });
});

describe("zoom state", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("clamps to 24..160 and defaults to 48", () => {
    expect(DEFAULT_HOUR_HEIGHT).toBe(48);
    expect(clampHourHeight(5)).toBe(MIN_HOUR_HEIGHT);
    expect(clampHourHeight(999)).toBe(MAX_HOUR_HEIGHT);
    expect(clampHourHeight(NaN)).toBe(DEFAULT_HOUR_HEIGHT);
  });

  it("keeps desktop and mobile separate and persists to storage", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
      },
    });
    setHourHeight("desktop", 80);
    expect(getHourHeight("desktop")).toBe(80);
    expect(getHourHeight("mobile")).toBe(DEFAULT_HOUR_HEIGHT);
    expect(store.get("calendar-hour-height:desktop")).toBe("80");
    expect(store.has("calendar-hour-height:mobile")).toBe(false);
    setHourHeight("desktop", DEFAULT_HOUR_HEIGHT);
  });
});

describe("pinch helpers", () => {
  it("keeps the time under the anchor in place", () => {
    const scrollTop = 300;
    const anchorY = 120;
    const oldH = 48;
    const newH = 96;
    const timeBefore = (scrollTop + anchorY) / oldH;
    const next = anchoredScrollTop(scrollTop, anchorY, oldH, newH);
    expect((next + anchorY) / newH).toBeCloseTo(timeBefore);
  });

  it("wheel pinch: spreading (negative deltaY) zooms in", () => {
    expect(wheelPinchScale(-10)).toBeGreaterThan(1);
    expect(wheelPinchScale(10)).toBeLessThan(1);
    expect(wheelPinchScale(0)).toBe(1);
  });

  it("labels every 2 hours when cramped", () => {
    expect(hourLabelStep(48)).toBe(1);
    expect(hourLabelStep(24)).toBe(2);
    expect(shouldShowHourLabel(3, 24)).toBe(false);
    expect(shouldShowHourLabel(4, 24)).toBe(true);
    expect(shouldShowHourLabel(3, 48)).toBe(true);
  });
});
