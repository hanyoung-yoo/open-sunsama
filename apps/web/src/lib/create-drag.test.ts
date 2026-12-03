import { describe, it, expect } from "vitest";
import {
  createAnchor,
  createDragRange,
  leftAnchorSlot,
  minuteAtY,
} from "./create-drag";

describe("minuteAtY", () => {
  it("reads the minute from the column top, at any hour height", () => {
    expect(minuteAtY({ clientY: 100 + 48 * 9, columnTop: 100, hourHeight: 48, startHour: 0 })).toBe(540);
    expect(minuteAtY({ clientY: 100 + 80 * 9.5, columnTop: 100, hourHeight: 80, startHour: 0 })).toBe(570);
  });
  it("works scrolled: a scrolled column's top is above the viewport", () => {
    // Scrolled 400px: the column top moved up by 400, the finger reads 14:00.
    expect(minuteAtY({ clientY: -300 + 48 * 14, columnTop: -300, hourHeight: 48, startHour: 0 })).toBe(840);
  });
  it("counts a timeline that starts later than midnight", () => {
    expect(minuteAtY({ clientY: 0, columnTop: 0, hourHeight: 48, startHour: 6 })).toBe(360);
  });
});

describe("createAnchor", () => {
  it("snaps down to the slot the press is in", () => {
    expect(createAnchor(547)).toBe(540);
    expect(createAnchor(554.9)).toBe(540);
    expect(createAnchor(555)).toBe(555);
  });
  it("stays inside the day", () => {
    expect(createAnchor(-5)).toBe(0);
    expect(createAnchor(1439)).toBe(1425);
  });
});

describe("createDragRange", () => {
  it("is an hour from the press slot before the finger moves", () => {
    expect(createDragRange({ anchorMin: 547, fingerMin: 550, stretched: false })).toEqual({
      startMin: 540,
      endMin: 600,
    });
  });
  it("stretches down with the finger, snapped to 15 minutes", () => {
    expect(createDragRange({ anchorMin: 540, fingerMin: 628, stretched: true })).toEqual({
      startMin: 540,
      endMin: 630,
    });
  });
  it("grows upward when dragged above the press, keeping the press slot", () => {
    expect(createDragRange({ anchorMin: 545, fingerMin: 482, stretched: true })).toEqual({
      startMin: 480,
      endMin: 555,
    });
  });
  it("never gets shorter than one slot", () => {
    expect(createDragRange({ anchorMin: 540, fingerMin: 541, stretched: true })).toEqual({
      startMin: 540,
      endMin: 555,
    });
  });
  it("never runs past midnight either way", () => {
    expect(createDragRange({ anchorMin: 1400, fingerMin: 1600, stretched: true })).toEqual({
      startMin: 1395,
      endMin: 1440,
    });
    expect(createDragRange({ anchorMin: 30, fingerMin: -90, stretched: true })).toEqual({
      startMin: 0,
      endMin: 45,
    });
    expect(createDragRange({ anchorMin: 1430, fingerMin: 1430, stretched: false })).toEqual({
      startMin: 1425,
      endMin: 1440,
    });
  });
});

describe("leftAnchorSlot", () => {
  it("is false inside the press slot and true outside it", () => {
    expect(leftAnchorSlot(541, 554)).toBe(false);
    expect(leftAnchorSlot(541, 556)).toBe(true);
    expect(leftAnchorSlot(541, 538)).toBe(true);
  });
});
