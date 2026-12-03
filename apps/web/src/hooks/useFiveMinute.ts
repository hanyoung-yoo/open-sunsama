import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getApi } from "@/lib/api";
import { taskKeys, timerKeys, timeBlockKeys } from "@/lib/query-keys";
import { toast } from "@/hooks/use-toast";
import { getFiveMinuteRun, setFiveMinuteRun } from "@/lib/five-minute";

/**
 * "5분만" actions: start the task's timer for a five-minute try, then keep
 * going or stop there. Answering cancels the push the server scheduled.
 */
export function useFiveMinute() {
  const qc = useQueryClient();

  const refresh = React.useCallback(() => {
    void qc.invalidateQueries({ queryKey: taskKeys.all });
    void qc.invalidateQueries({ queryKey: timerKeys.active() });
    void qc.invalidateQueries({ queryKey: timeBlockKeys.all });
  }, [qc]);

  const cancelPush = React.useCallback(async () => {
    const run = getFiveMinuteRun();
    if (!run?.jobId) return;
    try {
      await getApi().tasks.fiveMinuteCancel(run.taskId, run.jobId);
    } catch {
      // The push may already be out; the answer still counts.
    }
  }, []);

  const start = React.useCallback(
    async (task: { id: string; title: string }) => {
      try {
        const res = await getApi().tasks.fiveMinuteStart(task.id);
        qc.setQueryData(taskKeys.detail(task.id), res.task);
        setFiveMinuteRun({ taskId: task.id, title: task.title, endsAt: res.endsAt, jobId: res.jobId });
        toast({ title: "5분만 시작", description: "끝나면 계속할지 물어볼게요" });
      } catch (error) {
        toast({
          variant: "destructive",
          title: "5분만을 시작할 수 없어요",
          description: error instanceof Error ? error.message : undefined,
        });
      } finally {
        refresh();
      }
    },
    [qc, refresh]
  );

  /** Keep the timer running and drop the countdown. */
  const keepGoing = React.useCallback(async () => {
    await cancelPush();
    setFiveMinuteRun(null);
  }, [cancelPush]);

  /** Stop the timer; the time worked stays logged. */
  const stopHere = React.useCallback(
    async (taskId: string) => {
      await cancelPush();
      setFiveMinuteRun(null);
      try {
        await getApi().tasks.timerStop(taskId);
        toast({ title: "여기까지 기록했어요", description: "시작한 것만으로도 충분해요" });
      } catch (error) {
        toast({
          variant: "destructive",
          title: "타이머를 멈출 수 없어요",
          description: error instanceof Error ? error.message : undefined,
        });
      } finally {
        refresh();
      }
    },
    [cancelPush, refresh]
  );

  return { start, keepGoing, stopHere };
}
