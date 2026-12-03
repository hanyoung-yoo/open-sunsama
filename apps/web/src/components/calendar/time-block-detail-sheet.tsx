import * as React from "react";
import { format } from "date-fns";
import { Check, Trash2 } from "lucide-react";
import { useConfirmDraft } from "@/hooks/useMetacognition";
import type { TimeBlock } from "@open-sunsama/types";
import {
  useUpdateTimeBlock,
  useDeleteTimeBlock,
  useTask,
  useSubtasks,
  useUpdateSubtask,
} from "@/hooks";
import {
  Button,
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui";
import { PriorityBadge } from "@/components/ui/priority-badge";
import { SubtaskItem } from "@/components/ui/subtask-item";
import {
  TimeBlockTitleSection,
  TimeRangeSection,
  ColorSection,
} from "./time-block-form-sections";
import { NotesField } from "@/components/ui/notes-field";
import { FirstStepField, FiveMinuteButton } from "@/components/focus/first-step";

interface TimeBlockDetailSheetProps {
  timeBlock: TimeBlock | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Slide-over panel for viewing and editing time block details.
 * Includes full editing, color selection, and delete functionality.
 */
export function TimeBlockDetailSheet({
  timeBlock,
  open,
  onOpenChange,
}: TimeBlockDetailSheetProps) {
  const [title, setTitle] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [color, setColor] = React.useState<string | null>(null);
  const [startTime, setStartTime] = React.useState("");
  const [endTime, setEndTime] = React.useState("");
  const [showDeleteConfirm, setShowDeleteConfirm] = React.useState(false);

  const updateTimeBlock = useUpdateTimeBlock();
  const deleteTimeBlock = useDeleteTimeBlock();
  const confirmDraft = useConfirmDraft();

  // Fetch associated task and subtasks if linked
  const { data: linkedTask } = useTask(timeBlock?.taskId ?? "");
  const { data: subtasks = [] } = useSubtasks(timeBlock?.taskId ?? "");
  const updateSubtask = useUpdateSubtask();

  // Initialize form when time block changes
  React.useEffect(() => {
    if (timeBlock) {
      setTitle(timeBlock.title);
      setNotes(timeBlock.notes ?? "");
      setColor(timeBlock.color);

      // Format times for input fields
      const start = new Date(timeBlock.startTime);
      const end = new Date(timeBlock.endTime);
      setStartTime(format(start, "HH:mm"));
      setEndTime(format(end, "HH:mm"));
      setShowDeleteConfirm(false);
    }
  }, [timeBlock]);

  const handleSave = async (times?: { start: string; end: string }) => {
    if (!timeBlock) return;

    // Parse the time inputs back to full Date objects
    const blockDate = new Date(timeBlock.startTime);
    const [startHour, startMin] = (times?.start ?? startTime).split(":").map(Number);
    const [endHour, endMin] = (times?.end ?? endTime).split(":").map(Number);

    const newStartTime = new Date(blockDate);
    newStartTime.setHours(startHour ?? 0, startMin ?? 0, 0, 0);

    const newEndTime = new Date(blockDate);
    newEndTime.setHours(endHour ?? 0, endMin ?? 0, 0, 0);

    await updateTimeBlock.mutateAsync({
      id: timeBlock.id,
      data: {
        title: title.trim(),
        notes: notes.trim() || null,
        color: color,
        startTime: newStartTime,
        endTime: newEndTime,
      },
    });
  };

  const handleTitleBlur = () => {
    if (timeBlock && title.trim() !== timeBlock.title) {
      handleSave();
    }
  };

  const handleNotesBlur = () => {
    if (timeBlock && notes.trim() !== (timeBlock.notes ?? "")) {
      handleSave();
    }
  };

  // Time inputs report one committed value per edit, so save with it directly
  // (state from setStartTime/setEndTime isn't visible until the next render).
  const handleTimeChange = (start: string, end: string) => {
    setStartTime(start);
    setEndTime(end);
    if (!timeBlock) return;

    const [currentStartHour, currentStartMin] = format(
      new Date(timeBlock.startTime),
      "HH:mm"
    )
      .split(":")
      .map(Number);
    const [currentEndHour, currentEndMin] = format(
      new Date(timeBlock.endTime),
      "HH:mm"
    )
      .split(":")
      .map(Number);
    const [newStartHour, newStartMin] = start.split(":").map(Number);
    const [newEndHour, newEndMin] = end.split(":").map(Number);

    // Check if times have changed
    const startChanged =
      newStartHour !== currentStartHour || newStartMin !== currentStartMin;
    const endChanged =
      newEndHour !== currentEndHour || newEndMin !== currentEndMin;

    if (startChanged || endChanged) {
      void handleSave({ start, end });
    }
  };

  const handleColorChange = async (newColor: string) => {
    setColor(newColor);
    if (timeBlock) {
      await updateTimeBlock.mutateAsync({
        id: timeBlock.id,
        data: { color: newColor },
      });
    }
  };

  const handleDelete = async () => {
    if (!timeBlock) return;
    await deleteTimeBlock.mutateAsync(timeBlock.id);
    onOpenChange(false);
  };

  if (!timeBlock) return null;

  const blockStartTime = new Date(timeBlock.startTime);
  const blockEndTime = new Date(timeBlock.endTime);
  const durationMins = Math.round(
    (blockEndTime.getTime() - blockStartTime.getTime()) / 60000
  );

  const toggleSubtask = async (subtaskId: string, completed: boolean) => {
    if (!timeBlock?.taskId) return;
    await updateSubtask.mutateAsync({
      taskId: timeBlock.taskId,
      subtaskId,
      data: { completed: !completed },
    });
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col sm:max-w-sm p-4">
        <SheetHeader className="space-y-0 pb-3">
          <SheetTitle className="sr-only">타임블록 상세</SheetTitle>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <div
              className="h-3 w-3 rounded-full"
              style={{ backgroundColor: color || "#3B82F6" }}
            />
            <span>{format(blockStartTime, "M월 d일 (EEE)")}</span>
            {linkedTask && <PriorityBadge priority={linkedTask.priority} />}
          </div>
        </SheetHeader>

        <div className="flex-1 space-y-4 overflow-y-auto">
          {/* Title */}
          <TimeBlockTitleSection
            title={title}
            onChange={setTitle}
            onBlur={handleTitleBlur}
          />

          {timeBlock.isDraft && timeBlock.replacesBlockId && (
            <p className="rounded-md bg-muted px-2.5 py-1.5 text-xs text-muted-foreground">
              ↪ 기존 블록을 옮기는 재계획 초안이에요. 확정하면 기존 블록은 사라지고 캘린더 일정도 이 시간으로 옮겨져요.
            </p>
          )}

          {/* First step + five-minute start for the linked task */}
          {linkedTask && (
            <div className="flex items-center gap-2 rounded-md border border-border px-2.5 py-1.5">
              <FirstStepField
                taskId={linkedTask.id}
                value={linkedTask.firstStep}
                className="flex-1"
              />
              {!timeBlock.isDraft && <FiveMinuteButton task={linkedTask} size="sm" />}
            </div>
          )}

          {/* Time */}
          <TimeRangeSection
            startTime={startTime}
            endTime={endTime}
            durationMins={durationMins}
            onStartTimeChange={(v) => handleTimeChange(v, endTime)}
            onEndTimeChange={(v) => handleTimeChange(startTime, v)}
          />

          {/* Color */}
          <ColorSection color={color} onChange={handleColorChange} />

          {/* Subtasks - only show if task has subtasks */}
          {subtasks.length > 0 && (
            <div className="space-y-1.5">
              <span className="text-xs text-muted-foreground">하위 할 일</span>
              <div className="space-y-0.5">
                {subtasks.map((subtask) => (
                  <SubtaskItem
                    key={subtask.id}
                    subtask={subtask}
                    compact
                    onToggle={() =>
                      toggleSubtask(subtask.id, subtask.completed)
                    }
                    onUpdate={(newTitle) =>
                      updateSubtask.mutate({
                        taskId: timeBlock!.taskId!,
                        subtaskId: subtask.id,
                        data: { title: newTitle },
                      })
                    }
                  />
                ))}
              </div>
            </div>
          )}

          {/* Notes */}
          <div className="space-y-1.5">
            <span className="text-xs text-muted-foreground">메모</span>
            <NotesField
              notes={notes}
              onChange={setNotes}
              onBlur={handleNotesBlur}
              placeholder="메모 추가..."
              minHeight="60px"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 pt-3 border-t">
          {timeBlock.isDraft ? (
            <Button
              size="sm"
              className="h-7 text-xs"
              disabled={confirmDraft.isPending}
              onClick={() => confirmDraft.mutate(timeBlock.id, { onSuccess: () => onOpenChange(false) })}
            >
              <Check className="h-3.5 w-3.5" />
              초안 확정
            </Button>
          ) : (
            <span />
          )}
          {showDeleteConfirm ? (
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">삭제할까요?</span>
              <Button
                variant="destructive"
                size="sm"
                className="h-7 text-xs"
                onClick={handleDelete}
                disabled={deleteTimeBlock.isPending}
              >
                예
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-7 text-xs"
                onClick={() => setShowDeleteConfirm(false)}
              >
                아니요
              </Button>
            </div>
          ) : (
            <button
              onClick={() => setShowDeleteConfirm(true)}
              className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-destructive transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5" />
              삭제
            </button>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
