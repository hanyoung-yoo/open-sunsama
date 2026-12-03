import * as React from "react";
import type { CalendarEvent, TimeBlock } from "@open-sunsama/types";
import { withoutMirroredEvents } from "@/lib/mirror-events";
import { useCalendarEvents } from "./useCalendars";
import { useTimeBlocksForDateRange } from "./useTimeBlocks";

const NO_BLOCKS: ReadonlyArray<TimeBlock> = [];

/**
 * The calendar events a timeline draws: every event in [from, to] minus the
 * ones a block mirrors. Every calendar surface reads events through here, so
 * the mirror is hidden the same way everywhere.
 *
 * The blocks it compares against are fetched for the same range as the
 * events, so a view whose own block list covers a different span (the day
 * view's single-date list, the week's range) can't miss a block. The view's
 * own blocks are added too, which covers optimistic edits not yet saved.
 */
export function useVisibleCalendarEvents(
  from: string,
  to: string,
  viewBlocks: ReadonlyArray<TimeBlock> = NO_BLOCKS
) {
  const query = useCalendarEvents(from, to);
  const rangeStart = React.useMemo(() => new Date(from), [from]);
  const rangeEnd = React.useMemo(() => new Date(to), [to]);
  const { data: rangeBlocks } = useTimeBlocksForDateRange(rangeStart, rangeEnd);
  const fetched = query.data;
  const events = React.useMemo<CalendarEvent[]>(
    () =>
      withoutMirroredEvents(fetched ?? [], [
        ...(rangeBlocks ?? []),
        ...viewBlocks,
      ]),
    [fetched, rangeBlocks, viewBlocks]
  );
  return { ...query, data: events };
}
