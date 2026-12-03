import * as React from "react";
import type { TimeBlock } from "@open-sunsama/types";
import { useMoveTask, useMoveTimeBlock } from "@/hooks";
import { dayKey } from "@/lib/mobile-drag";

/** Drag ids for time blocks, telling them apart from external events. */
export const BLOCK_DRAG_PREFIX = "block:";

/**
 * Saves a time block dropped by a mobile drag, the same way the desktop
 * calendar does: `useMoveTimeBlock` (which also sends the new `date`),
 * and a task dropped on another day moves to that day with it. Drafts
 * stay drafts; only their times change.
 */
export function useMobileBlockMove() {
  const moveTimeBlock = useMoveTimeBlock();
  const moveTask = useMoveTask();
  const { mutate: moveBlock } = moveTimeBlock;
  const { mutate: moveTaskTo } = moveTask;
  return React.useCallback(
    (block: TimeBlock, startTime: Date, endTime: Date) => {
      moveBlock({ id: block.id, startTime, endTime });
      const dropDate = dayKey(startTime);
      if (block.taskId && dayKey(new Date(block.startTime)) !== dropDate) {
        moveTaskTo({ id: block.taskId, targetDate: dropDate });
      }
    },
    [moveBlock, moveTaskTo]
  );
}
