import {
  layoutOverlappingItems,
  type LayoutItem,
  type LayoutResult,
} from "@/components/calendar/event-layout";

/** Narrowest lane that still shows a few characters of a title. */
export const MIN_LANE_PX = 24;
/** Most lanes a mobile 3-day / week column draws side by side. */
export const MAX_LANES = 3;

/** How many lanes a day column of `columnWidthPx` can draw. */
export function maxLanesFor(columnWidthPx: number): number {
  return Math.max(1, Math.min(MAX_LANES, Math.floor(columnWidthPx / MIN_LANE_PX)));
}

export interface LaneOverflow {
  /** Earliest start among the hidden items: where the `+N` sits. */
  start: Date;
  /** Ids of the items the column had no lane for. */
  hiddenIds: string[];
}

export interface CappedLayout {
  /** Lane of every drawn item. Hidden items have none. */
  lanes: Map<string, LayoutResult>;
  overflows: LaneOverflow[];
}

/**
 * Side-by-side lanes for a narrow day column, as the desktop packs them,
 * but never more than `maxLanes`: items that would need another lane are
 * left out and counted in a `+N` marker per overlapping run of them.
 */
export function layoutWithOverflow(items: LayoutItem[], maxLanes: number): CappedLayout {
  const full = layoutOverlappingItems(items);
  const lanes = new Map<string, LayoutResult>();
  const hidden: LayoutItem[] = [];
  for (const item of items) {
    const layout = full.get(item.id);
    if (!layout) continue;
    if (layout.lane >= maxLanes) {
      hidden.push(item);
      continue;
    }
    lanes.set(item.id, {
      lane: layout.lane,
      columnCount: Math.min(layout.columnCount, maxLanes),
    });
  }

  hidden.sort((a, b) => a.start.getTime() - b.start.getTime());
  const overflows: LaneOverflow[] = [];
  let runEnd = -Infinity;
  for (const item of hidden) {
    const last = overflows[overflows.length - 1];
    if (last && item.start.getTime() < runEnd) {
      last.hiddenIds.push(item.id);
    } else {
      overflows.push({ start: item.start, hiddenIds: [item.id] });
      runEnd = -Infinity;
    }
    runEnd = Math.max(runEnd, item.end.getTime());
  }
  return { lanes, overflows };
}

/** CSS left / width of a lane inside a column, with a 2px gutter. */
export function laneBox(layout: LayoutResult): { left: string; width: string } {
  const share = 100 / layout.columnCount;
  return {
    left: `calc(${share * layout.lane}% + 2px)`,
    width: `calc(${share}% - ${layout.lane === layout.columnCount - 1 ? 4 : 2}px)`,
  };
}
