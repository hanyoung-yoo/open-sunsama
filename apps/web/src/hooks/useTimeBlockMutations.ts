import { useMutation, useQueryClient } from "@tanstack/react-query";
import type {
  TimeBlock,
  CreateTimeBlockInput,
  UpdateTimeBlockInput,
  QuickScheduleInput,
  AutoScheduleInput,
} from "@open-sunsama/types";
import {
  createTimeBlockWithMirror,
  deleteTimeBlockWithMirror,
  updateTimeBlockWithMirror,
} from "@/lib/time-block-writes";
import { getApi } from "@/lib/api";
import { toast } from "@/hooks/use-toast";
import { timeBlockKeys } from "@/lib/query-keys";
import { trackGoal } from "@/lib/analytics";
import { queueBlockCreate, queueBlockDelete, shouldQueueEdit } from "@/lib/offline-queue";

/**
 * Create a new time block
 */
export function useCreateTimeBlock() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: CreateTimeBlockInput): Promise<TimeBlock> =>
      // Offline: shown under a temporary id, created when back online.
      shouldQueueEdit() ? queueBlockCreate(data) : createTimeBlockWithMirror(data),
    onSuccess: (newTimeBlock) => {
      trackGoal("create_time_block");
      // Invalidate and refetch time block lists
      queryClient.invalidateQueries({ queryKey: timeBlockKeys.lists() });

      // Add the new time block to the cache
      queryClient.setQueryData(
        timeBlockKeys.detail(newTimeBlock.id),
        newTimeBlock
      );

      toast({
        title: "타임블록을 만들었어요",
        description: `"${newTimeBlock.title}"을(를) 일정에 배치했어요.`,
      });
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        title: "타임블록을 만들지 못했어요",
        description: error instanceof Error ? error.message : "알 수 없는 오류",
      });
    },
  });
}

/**
 * Update an existing time block
 */
export function useUpdateTimeBlock() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      data,
    }: {
      id: string;
      data: UpdateTimeBlockInput;
    }): Promise<TimeBlock> => updateTimeBlockWithMirror(id, data),
    onSuccess: (updatedTimeBlock) => {
      // Update the time block in cache
      queryClient.setQueryData(
        timeBlockKeys.detail(updatedTimeBlock.id),
        updatedTimeBlock
      );

      // Invalidate lists to ensure consistency
      queryClient.invalidateQueries({ queryKey: timeBlockKeys.lists() });
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        title: "타임블록을 수정하지 못했어요",
        description: error instanceof Error ? error.message : "알 수 없는 오류",
      });
    },
  });
}

/**
 * Delete a time block
 */
export function useDeleteTimeBlock() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string): Promise<string> => {
      if (shouldQueueEdit()) {
        queueBlockDelete(queryClient, id);
        return id;
      }
      return deleteTimeBlockWithMirror(id);
    },
    onSuccess: (deletedId) => {
      // Remove from cache
      queryClient.removeQueries({ queryKey: timeBlockKeys.detail(deletedId) });

      // Invalidate lists
      queryClient.invalidateQueries({ queryKey: timeBlockKeys.lists() });

      toast({
        title: "타임블록을 삭제했어요",
      });
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        title: "타임블록을 삭제하지 못했어요",
        description: error instanceof Error ? error.message : "알 수 없는 오류",
      });
    },
  });
}

/**
 * Quick schedule - create a time block from a task
 */
export function useQuickSchedule() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: QuickScheduleInput): Promise<TimeBlock> => {
      const api = getApi();
      return await api.timeBlocks.quickSchedule(data);
    },
    onSuccess: (newTimeBlock) => {
      trackGoal("create_time_block");
      queryClient.invalidateQueries({ queryKey: timeBlockKeys.lists() });
      queryClient.setQueryData(
        timeBlockKeys.detail(newTimeBlock.id),
        newTimeBlock
      );

      toast({
        title: "할 일을 일정에 배치했어요",
        description: `"${newTimeBlock.title}"을(를) 캘린더에 추가했어요.`,
      });
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        title: "할 일을 일정에 배치하지 못했어요",
        description: error instanceof Error ? error.message : "알 수 없는 오류",
      });
    },
  });
}

/**
 * Auto schedule - create a time block from a task at the next available slot
 * The API automatically finds the best time within working hours (9 AM - 6 PM)
 */
export function useAutoSchedule() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: AutoScheduleInput): Promise<TimeBlock> => {
      const api = getApi();
      return await api.timeBlocks.autoSchedule(data);
    },
    onSuccess: (newTimeBlock) => {
      trackGoal("create_time_block");
      queryClient.invalidateQueries({ queryKey: timeBlockKeys.lists() });
      queryClient.setQueryData(
        timeBlockKeys.detail(newTimeBlock.id),
        newTimeBlock
      );

      toast({
        title: "할 일을 일정에 배치했어요",
        description: `"${newTimeBlock.title}"을(를) 캘린더에 추가했어요.`,
      });
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        title: "할 일을 일정에 배치하지 못했어요",
        description: error instanceof Error ? error.message : "알 수 없는 오류",
      });
    },
  });
}

// Timer-related mutations are owned by ./useTimeBlockTimer and are
// re-exported from ./useTimeBlocks (the public barrel for this domain).
// We deliberately do NOT re-export them from here — useTimeBlockTimer
// imports useUpdateTimeBlock from this file, and re-exporting through
// here would create a chunk-level cycle.
