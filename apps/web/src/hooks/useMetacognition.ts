/**
 * Hooks for the metacognition loop: won't-do, carry-over, reasons, the
 * weekly insights and draft time blocks.
 */
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { DEFAULT_REASON_CHIPS } from "@open-sunsama/utils/metacognition";
import type { RawTimeBlockRow, ReasonInput, TaskReasonKind } from "@open-sunsama/types";
import { getApi } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { taskKeys, timeBlockKeys } from "@/lib/query-keys";
import { toast } from "@/hooks/use-toast";
import { mirrorSync, type MirrorBlock } from "@/lib/calendar-mirror";
import { queueBlockConfirm, shouldQueueEdit } from "@/lib/offline-queue";

export const insightKeys = {
  all: ["insights"] as const,
  weekly: (weekStart: string) => [...insightKeys.all, "weekly", weekStart] as const,
  reasons: (taskId: string) => [...insightKeys.all, "task-reasons", taskId] as const,
};

function refreshTasks(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: taskKeys.all });
  qc.invalidateQueries({ queryKey: timeBlockKeys.lists() });
  qc.invalidateQueries({ queryKey: insightKeys.all });
}

function refreshUser(qc: QueryClient) {
  // New custom chips are saved on the user's preferences.
  qc.invalidateQueries({ queryKey: ["auth", "me"] });
}

/** Built-in chips first, then the user's own, without duplicates. */
export function useReasonChips(): string[] {
  const { user } = useAuth();
  const custom = user?.preferences?.reasonChips ?? [];
  return [...DEFAULT_REASON_CHIPS, ...custom.filter((c) => !(DEFAULT_REASON_CHIPS as readonly string[]).includes(c))];
}

export function useWontDoTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ taskId, reason }: { taskId: string; reason?: ReasonInput }) =>
      getApi().metacognition.wontDo(taskId, reason),
    onSuccess: (_res, { reason }) => {
      refreshTasks(qc);
      if (reason?.chips?.length) refreshUser(qc);
    },
    onError: (error) =>
      toast({
        variant: "destructive",
        title: "Won't do로 바꾸지 못했어요",
        description: error instanceof Error ? error.message : "알 수 없는 오류",
      }),
  });
}

export function useUndoWontDo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (taskId: string) => getApi().metacognition.undoWontDo(taskId),
    onSuccess: () => refreshTasks(qc),
  });
}

export function useCarryOver() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      taskId,
      scheduledDate,
      reason,
    }: {
      taskId: string;
      scheduledDate: string | null;
      reason?: ReasonInput;
    }) => getApi().metacognition.carryOver(taskId, scheduledDate, reason),
    onSuccess: (_res, { reason }) => {
      refreshTasks(qc);
      if (reason?.chips?.length) refreshUser(qc);
    },
    onError: (error) =>
      toast({
        variant: "destructive",
        title: "이월하지 못했어요",
        description: error instanceof Error ? error.message : "알 수 없는 오류",
      }),
  });
}

export function useAddReason() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ taskId, kind, reason }: { taskId: string; kind: TaskReasonKind; reason: ReasonInput }) =>
      getApi().metacognition.addReason(taskId, kind, reason),
    onSuccess: (_res, { taskId, reason }) => {
      qc.invalidateQueries({ queryKey: insightKeys.reasons(taskId) });
      qc.invalidateQueries({ queryKey: insightKeys.all });
      if (reason.chips?.length) refreshUser(qc);
    },
  });
}

export function useTaskReasons(taskId: string | undefined) {
  return useQuery({
    queryKey: insightKeys.reasons(taskId ?? ""),
    queryFn: () => getApi().metacognition.listReasons(taskId!),
    enabled: !!taskId,
  });
}

export function useWeeklyInsights(weekStart: string) {
  return useQuery({
    queryKey: insightKeys.weekly(weekStart),
    queryFn: () => getApi().metacognition.weekly(weekStart),
  });
}

/** Confirmed blocks go to the calendar now, the same way a new block does. */
/**
 * Writes newly confirmed blocks to the calendar. A re-plan draft took over
 * the replaced block's event, so syncing it moves that event to the new time.
 */
export function mirrorConfirmed(rows: RawTimeBlockRow[], sync: (b: MirrorBlock) => Promise<void> = mirrorSync) {
  for (const row of rows) {
    if (row.isDraft) continue;
    if (!row.externalEventId || row.replacedBlockId) void sync(row as MirrorBlock);
  }
}

export function useConfirmDrafts() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (date: string) => {
      const rows = await getApi().metacognition.confirmDrafts(date);
      mirrorConfirmed(rows);
      return rows;
    },
    onSuccess: (rows) => {
      qc.invalidateQueries({ queryKey: timeBlockKeys.lists() });
      toast({ title: `초안 ${rows.length}개를 확정했어요` });
    },
    onError: (error) => confirmFailed(qc, error),
  });
}

export function useConfirmDraft() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (blockId: string) => {
      if (shouldQueueEdit()) {
        queueBlockConfirm(qc, blockId);
        return null;
      }
      const row = await getApi().metacognition.confirmDraft(blockId);
      mirrorConfirmed([row]);
      return row;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: timeBlockKeys.lists() }),
    onError: (error) => confirmFailed(qc, error),
  });
}

/** A failed confirm changed nothing; refresh so the calendar shows the real state. */
function confirmFailed(qc: ReturnType<typeof useQueryClient>, error: unknown) {
  qc.invalidateQueries({ queryKey: timeBlockKeys.lists() });
  toast({
    title: "초안을 확정하지 못했어요",
    description: error instanceof Error ? error.message : "알 수 없는 오류",
    variant: "destructive",
  });
}

export function useDeleteDrafts() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (date: string) => getApi().metacognition.deleteDrafts(date),
    onSuccess: (count) => {
      qc.invalidateQueries({ queryKey: timeBlockKeys.lists() });
      toast({ title: `초안 ${count}개를 지웠어요` });
    },
  });
}
