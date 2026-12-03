import * as React from "react";
import { useFiveMinute } from "@/hooks/useFiveMinute";
import { format, addDays, startOfWeek } from "date-fns";
import { useNavigate } from "@tanstack/react-router";
import {
  Focus,
  Timer,
  Calendar,
  ArrowUp,
  ArrowDown,
  CalendarArrowUp,
  Eye,
  EyeOff,
  Copy,
  Trash2,
  Archive,
  Repeat,
  Flag,
  AlarmClock,
  FolderOpen,
  Hourglass,
  Ban,
} from "lucide-react";
import { openReasonPrompt } from "@/lib/reason-prompt";
import type { Task, CreateTaskSeriesInput, TaskPriority } from "@open-sunsama/types";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuTrigger,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  PriorityIcon,
  PRIORITY_LABELS,
} from "@/components/ui";
import {
  useUpdateTask,
  useDeleteTask,
  useCreateTask,
  useReorderTasks,
  useTasks,
} from "@/hooks/useTasks";
import { useAutoSchedule } from "@/hooks";
import { useSubtasks } from "@/hooks/useSubtasks";
import { useCreateTaskSeries } from "@/hooks/useTaskSeries";
import { formatShortcut, SHORTCUTS } from "@/hooks/useKeyboardShortcuts";
import { toast } from "@/hooks/use-toast";
import { RepeatConfigDialog } from "./repeat-config-popover";
import { SnoozeDialog } from "@/components/backlog/snooze-dialog";
import { useBacklogFolders } from "@/hooks/useBacklogFolders";
import { HORIZON_LABELS, HORIZON_ORDER, snoozeDate } from "@/lib/backlog";
import { cn } from "@/lib/utils";

const PRIORITIES: TaskPriority[] = ["P0", "P1", "P2", "P3"];

interface TaskContextMenuProps {
  task: Task;
  children: React.ReactNode;
  onEdit?: () => void;
  onFocus?: () => void;
}

export function TaskContextMenu({
  task,
  children,
  onEdit: _onEdit,
  onFocus: _onFocus,
}: TaskContextMenuProps) {
  const navigate = useNavigate();
  const updateTask = useUpdateTask();
  const deleteTask = useDeleteTask();
  const createTask = useCreateTask();
  const reorderTasks = useReorderTasks();
  const autoSchedule = useAutoSchedule();
  const createTaskSeries = useCreateTaskSeries();
  const fiveMinute = useFiveMinute();

  // State for repeat config dialog
  const [repeatDialogOpen, setRepeatDialogOpen] = React.useState(false);
  const [snoozeOpen, setSnoozeOpen] = React.useState(false);
  const { data: folders = [] } = useBacklogFolders();
  const inBacklog = !task.scheduledDate;
  const snoozeFor = (kind: "day" | "week") => {
    const until = snoozeDate(kind, format(new Date(), "yyyy-MM-dd"));
    updateTask.mutate({ id: task.id, data: { scheduledDate: null, snoozeUntil: until } });
    toast({ title: `${until}까지 미뤘어요` });
  };

  // Fetch tasks for the same date/backlog to support reordering
  const { data: tasksInSameList } = useTasks(
    task.scheduledDate
      ? { scheduledDate: task.scheduledDate }
      : { backlog: true }
  );

  // Fetch subtasks to check if the task has any
  const { data: subtasks } = useSubtasks(task.id);
  const hasSubtasks = subtasks && subtasks.length > 0;

  const handleFocus = () => {
    // Navigate to focus mode for this task
    navigate({ to: "/app/focus/$taskId", params: { taskId: task.id } });
  };

  const handleAddToCalendar = async () => {
    const today = format(new Date(), "yyyy-MM-dd");
    const isToday = task.scheduledDate === today || !task.scheduledDate;
    let currentTime: string | undefined;
    if (isToday) {
      const now = new Date();
      currentTime = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
    }
    await autoSchedule.mutateAsync({ taskId: task.id, currentTime });
  };

  const handleMoveToTop = async () => {
    if (!tasksInSameList || tasksInSameList.length === 0) return;

    // Get all incomplete tasks sorted by position
    const incompleteTasks = tasksInSameList
      .filter((t) => !t.completedAt)
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));

    // Move current task to top
    const newOrder = [
      task.id,
      ...incompleteTasks.filter((t) => t.id !== task.id).map((t) => t.id),
    ];

    const dateKey = task.scheduledDate || "backlog";
    await reorderTasks.mutateAsync({ date: dateKey, taskIds: newOrder });

    toast({
      title: "맨 위로 옮겼어요",
      description: `"${task.title}"을(를) 목록 맨 위로 옮겼어요.`,
    });
  };

  const handleMoveToBottom = async () => {
    if (!tasksInSameList || tasksInSameList.length === 0) return;

    // Get all incomplete tasks sorted by position
    const incompleteTasks = tasksInSameList
      .filter((t) => !t.completedAt)
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));

    // Move current task to bottom
    const newOrder = [
      ...incompleteTasks.filter((t) => t.id !== task.id).map((t) => t.id),
      task.id,
    ];

    const dateKey = task.scheduledDate || "backlog";
    await reorderTasks.mutateAsync({ date: dateKey, taskIds: newOrder });

    toast({
      title: "맨 아래로 옮겼어요",
      description: `"${task.title}"을(를) 목록 맨 아래로 옮겼어요.`,
    });
  };

  const handleDeferToNextWeek = async () => {
    // Calculate next Monday relative to the task's current scheduled date
    const referenceDate = task.scheduledDate
      ? new Date(task.scheduledDate + "T00:00:00")
      : new Date();
    const nextMonday = addDays(startOfWeek(referenceDate, { weekStartsOn: 1 }), 7);
    const nextMondayStr = format(nextMonday, "yyyy-MM-dd");

    await updateTask.mutateAsync({
      id: task.id,
      data: { scheduledDate: nextMondayStr },
    });

    toast({
      title: "할 일을 미뤘어요",
      description: `"${task.title}" moved to ${format(nextMonday, "M월 d일 (EEE)")}.`,
    });
  };

  const handleDeferToBacklog = async () => {
    if (task.scheduledDate === null) return;

    await updateTask.mutateAsync({
      id: task.id,
      data: { scheduledDate: null },
    });

    toast({
      title: "할 일을 미뤘어요",
      description: `"${task.title}"을(를) 백로그로 옮겼어요.`,
    });
  };

  const handlePriorityChange = async (priority: TaskPriority) => {
    await updateTask.mutateAsync({
      id: task.id,
      data: { priority },
    });

    toast({
      title: "우선순위를 바꿨어요",
      description: `"${task.title}"의 우선순위를 ${PRIORITY_LABELS[priority]}(으)로 바꿨어요.`,
    });
  };

  const handleToggleHideSubtasks = async () => {
    const newHiddenState = !task.subtasksHidden;
    await updateTask.mutateAsync({
      id: task.id,
      data: { subtasksHidden: newHiddenState },
    });
    toast({
      title: newHiddenState ? "하위 할 일 숨김" : "하위 할 일 표시",
    });
  };

  const handleDuplicate = async () => {
    await createTask.mutateAsync({
      title: task.title,
      notes: task.notes ?? undefined,
      priority: task.priority,
      scheduledDate: task.scheduledDate ?? undefined,
      estimatedMins: task.estimatedMins ?? undefined,
    });

    toast({
      title: "할 일을 복제했어요",
      description: `"${task.title}"의 사본을 만들었어요.`,
    });
  };

  const handleRepeatSave = async (config: CreateTaskSeriesInput) => {
    // Create a series with task details
    await createTaskSeries.mutateAsync({
      ...config,
      title: task.title,
      notes: task.notes ?? undefined,
      priority: task.priority,
      estimatedMins: task.estimatedMins ?? undefined,
    });
  };

  const handleDelete = async () => {
    const deletedTask = task;

    await deleteTask.mutateAsync(task.id);

    toast({
      title: "할 일을 삭제했어요",
      description: `"${deletedTask.title}"을(를) 삭제했어요.`,
      action: (
        <button
          className="text-primary hover:underline text-sm font-medium"
          onClick={async () => {
            toast({
              title: "되돌릴 수 없어요",
              description: "삭제한 할 일은 되돌릴 수 없어요.",
            });
          }}
        >
          되돌리기
        </button>
      ),
    });
  };

  return (
    <>
      <ContextMenu>
        <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
        <ContextMenuContent className="w-56">
          {/* Focus */}
          <ContextMenuItem onClick={handleFocus}>
            <Focus className="mr-2 h-4 w-4" />
            집중
            <ContextMenuShortcut>
              {SHORTCUTS.focus && formatShortcut(SHORTCUTS.focus)}
            </ContextMenuShortcut>
          </ContextMenuItem>

          {/* Five-minute try */}
          {!task.completedAt && (
            <ContextMenuItem
              onClick={() => void fiveMinute.start({ id: task.id, title: task.title })}
            >
              <Timer className="mr-2 h-4 w-4" />
              5분만 시작
            </ContextMenuItem>
          )}

          {/* Add to calendar */}
          <ContextMenuItem onClick={handleAddToCalendar}>
            <Calendar className="mr-2 h-4 w-4" />
            캘린더에 추가
            <ContextMenuShortcut>
              {SHORTCUTS.addToCalendar &&
                formatShortcut(SHORTCUTS.addToCalendar)}
            </ContextMenuShortcut>
          </ContextMenuItem>

          <ContextMenuSeparator />

          {/* Move to top */}
          <ContextMenuItem onClick={handleMoveToTop}>
            <ArrowUp className="mr-2 h-4 w-4" />
            맨 위로 이동
            <ContextMenuShortcut>
              {SHORTCUTS.moveToTop && formatShortcut(SHORTCUTS.moveToTop)}
            </ContextMenuShortcut>
          </ContextMenuItem>

          {/* Move to bottom */}
          <ContextMenuItem onClick={handleMoveToBottom}>
            <ArrowDown className="mr-2 h-4 w-4" />
            맨 아래로 이동
            <ContextMenuShortcut>
              {SHORTCUTS.moveToBottom && formatShortcut(SHORTCUTS.moveToBottom)}
            </ContextMenuShortcut>
          </ContextMenuItem>

          <ContextMenuSeparator />

          {/* Defer to next week */}
          <ContextMenuItem onClick={handleDeferToNextWeek}>
            <CalendarArrowUp className="mr-2 h-4 w-4" />
            다음 주로 미루기
            <ContextMenuShortcut>
              {SHORTCUTS.deferToNextWeek &&
                formatShortcut(SHORTCUTS.deferToNextWeek)}
            </ContextMenuShortcut>
          </ContextMenuItem>

          <ContextMenuItem onClick={handleDeferToBacklog}>
            <Archive className="mr-2 h-4 w-4" />
            백로그로 미루기
            <ContextMenuShortcut>
              {SHORTCUTS.moveToBacklog &&
                formatShortcut(SHORTCUTS.moveToBacklog)}
            </ContextMenuShortcut>
          </ContextMenuItem>

          <ContextMenuSub>
            <ContextMenuSubTrigger>
              <AlarmClock className="mr-2 h-4 w-4" />
              미루기
            </ContextMenuSubTrigger>
            <ContextMenuSubContent>
              <ContextMenuItem onClick={() => snoozeFor("day")}>하루 미루기</ContextMenuItem>
              <ContextMenuItem onClick={() => snoozeFor("week")}>일주일 미루기</ContextMenuItem>
              <ContextMenuItem onSelect={() => setSnoozeOpen(true)}>날짜 선택…</ContextMenuItem>
              {task.snoozeUntil && (
                <ContextMenuItem
                  onClick={() => updateTask.mutate({ id: task.id, data: { snoozeUntil: null } })}
                >
                  미루기 취소
                </ContextMenuItem>
              )}
            </ContextMenuSubContent>
          </ContextMenuSub>

          {inBacklog && (
            <>
              <ContextMenuSub>
                <ContextMenuSubTrigger>
                  <Hourglass className="mr-2 h-4 w-4" />
                  시기
                </ContextMenuSubTrigger>
                <ContextMenuSubContent>
                  {HORIZON_ORDER.map((h) => (
                    <ContextMenuItem
                      key={h}
                      className={cn(task.timeHorizon === h && "bg-accent")}
                      onClick={() => updateTask.mutate({ id: task.id, data: { timeHorizon: h } })}
                    >
                      {HORIZON_LABELS[h]}
                    </ContextMenuItem>
                  ))}
                </ContextMenuSubContent>
              </ContextMenuSub>
              <ContextMenuSub>
                <ContextMenuSubTrigger>
                  <FolderOpen className="mr-2 h-4 w-4" />
                  폴더로 이동
                </ContextMenuSubTrigger>
                <ContextMenuSubContent>
                  <ContextMenuItem
                    className={cn(!task.backlogFolderId && "bg-accent")}
                    onClick={() => updateTask.mutate({ id: task.id, data: { backlogFolderId: null } })}
                  >
                    폴더 없음
                  </ContextMenuItem>
                  {folders.map((f) => (
                    <ContextMenuItem
                      key={f.id}
                      className={cn(task.backlogFolderId === f.id && "bg-accent")}
                      onClick={() => updateTask.mutate({ id: task.id, data: { backlogFolderId: f.id } })}
                    >
                      {f.name}
                    </ContextMenuItem>
                  ))}
                </ContextMenuSubContent>
              </ContextMenuSub>
            </>
          )}

          <ContextMenuItem
            onClick={() =>
              updateTask.mutate({ id: task.id, data: { archivedAt: new Date().toISOString() } })
            }
          >
            <Archive className="mr-2 h-4 w-4" />
            보관
          </ContextMenuItem>

          {!task.completedAt && (
            <ContextMenuItem
              onClick={() =>
                openReasonPrompt({ kind: "wont_do", taskId: task.id, title: task.title })
              }
            >
              <Ban className="mr-2 h-4 w-4" />
              Won't do
            </ContextMenuItem>
          )}

          <ContextMenuSeparator />

          {/* Priority */}
          <ContextMenuSub>
            <ContextMenuSubTrigger>
              <Flag className="mr-2 h-4 w-4" />
              우선순위
            </ContextMenuSubTrigger>
            <ContextMenuSubContent>
              {PRIORITIES.map((priority) => (
                <ContextMenuItem
                  key={priority}
                  onClick={() => handlePriorityChange(priority)}
                  className={cn(
                    "gap-2",
                    task.priority === priority && "bg-accent"
                  )}
                >
                  <PriorityIcon priority={priority} />
                  <span>{PRIORITY_LABELS[priority]}</span>
                </ContextMenuItem>
              ))}
            </ContextMenuSubContent>
          </ContextMenuSub>

          <ContextMenuSeparator />

          {/* Hide subtasks - only show if task has subtasks */}
          {hasSubtasks && (
            <ContextMenuItem onClick={handleToggleHideSubtasks}>
              {task.subtasksHidden ? (
                <Eye className="mr-2 h-4 w-4" />
              ) : (
                <EyeOff className="mr-2 h-4 w-4" />
              )}
              {task.subtasksHidden ? "하위 할 일 보기" : "하위 할 일 숨기기"}
              <ContextMenuShortcut>
                {SHORTCUTS.hideSubtasks &&
                  formatShortcut(SHORTCUTS.hideSubtasks)}
              </ContextMenuShortcut>
            </ContextMenuItem>
          )}

          {/* Duplicate */}
          <ContextMenuItem onClick={handleDuplicate}>
            <Copy className="mr-2 h-4 w-4" />
            복제
            <ContextMenuShortcut>
              {SHORTCUTS.duplicate && formatShortcut(SHORTCUTS.duplicate)}
            </ContextMenuShortcut>
          </ContextMenuItem>

          {/* Repeat - only show if task is not already part of a series */}
          {!task.seriesId && (
            <ContextMenuItem onSelect={() => setRepeatDialogOpen(true)}>
              <Repeat className="mr-2 h-4 w-4" />
              Repeat...
            </ContextMenuItem>
          )}

          <ContextMenuSeparator />

          {/* Remove from tasks */}
          <ContextMenuItem
            onClick={handleDelete}
            className="text-destructive focus:text-destructive focus:bg-destructive/10"
          >
            <Trash2 className="mr-2 h-4 w-4" />
            할 일에서 삭제
            <ContextMenuShortcut>
              {SHORTCUTS.deleteTask && formatShortcut(SHORTCUTS.deleteTask)}
            </ContextMenuShortcut>
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>

      <SnoozeDialog task={task} open={snoozeOpen} onOpenChange={setSnoozeOpen} />

      {/* Repeat Config Dialog - rendered outside context menu */}
      {!task.seriesId && (
        <RepeatConfigDialog
          title={task.title}
          initialConfig={{
            notes: task.notes ?? undefined,
            priority: task.priority,
            estimatedMins: task.estimatedMins ?? undefined,
          }}
          onSave={handleRepeatSave}
          open={repeatDialogOpen}
          onOpenChange={setRepeatDialogOpen}
        />
      )}
    </>
  );
}
