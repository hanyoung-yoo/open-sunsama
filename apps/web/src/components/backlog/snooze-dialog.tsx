import * as React from "react";
import { format } from "date-fns";
import type { Task } from "@open-sunsama/types";
import { useUpdateTask } from "@/hooks/useTasks";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui";

/** Pick the day a task comes back. It leaves its column and returns on that morning. */
export function SnoozeDialog({
  task,
  open,
  onOpenChange,
}: {
  task: Task;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const update = useUpdateTask();
  const today = format(new Date(), "yyyy-MM-dd");
  const [date, setDate] = React.useState("");
  const valid = date > today;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>다시 볼 날짜…</DialogTitle>
          <DialogDescription>“{task.title}”이(가) 그날의 칸으로 돌아와요.</DialogDescription>
        </DialogHeader>
        <input
          type="date"
          min={format(new Date(Date.now() + 86_400_000), "yyyy-MM-dd")}
          value={date}
          onChange={(e) => setDate(e.target.value)}
          aria-label="미루기 날짜"
          className="h-9 rounded-md border bg-background px-2 text-sm"
        />
        <DialogFooter>
          <Button
            disabled={!valid}
            onClick={() => {
              update.mutate({ id: task.id, data: { scheduledDate: null, snoozeUntil: date } });
              onOpenChange(false);
            }}
          >
미루기
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
