/**
 * Decides whether a just-completed task ran late, and says how, for the
 * one-tap "why?" prompt.
 */
import { format } from "date-fns";
import { estimateDelta, formatEstimateDelta, isLateCompletion } from "@open-sunsama/utils/metacognition";

export interface LateCheckTask {
  id: string;
  estimatedMins?: number | null;
  actualMins?: number | null;
}

export interface LateCheckBlock {
  taskId: string | null;
  endTime: Date | string;
}

/** Latest end among the task's blocks, or null when it has none. */
export function lastBlockEnd(taskId: string, blocks: LateCheckBlock[]): Date | null {
  let latest: Date | null = null;
  for (const b of blocks) {
    if (b.taskId !== taskId) continue;
    const end = new Date(b.endTime);
    if (Number.isNaN(end.getTime())) continue;
    if (!latest || end > latest) latest = end;
  }
  return latest;
}

/** A short reason the completion counts as late, or null when it doesn't. */
export function lateCompletionDetail(
  task: LateCheckTask,
  blocks: LateCheckBlock[],
  completedAt: Date
): string | null {
  const end = lastBlockEnd(task.id, blocks);
  if (!isLateCompletion({ ...task, lastBlockEnd: end, completedAt })) return null;
  const delta = estimateDelta(task.estimatedMins, task.actualMins);
  if (delta !== null && delta > 0) return formatEstimateDelta(delta);
  return `블록 종료(${format(end!, "HH:mm")}) 이후 완료`;
}
