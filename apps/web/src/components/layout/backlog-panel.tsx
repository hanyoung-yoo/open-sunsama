import * as React from "react";
import { Plus, Eraser, Archive, FolderPlus, ListFilter,
  Ban,
} from "lucide-react";
import { format } from "date-fns";
import { useDroppable } from "@dnd-kit/core";
import { useSortable } from "@dnd-kit/sortable";
import {
  SortableContext,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { Task } from "@open-sunsama/types";
import { useTasks, useCompleteTask } from "@/hooks/useTasks";
import {
  useBacklogFolders,
  useCreateBacklogFolder,
  useDeleteBacklogFolder,
} from "@/hooks/useBacklogFolders";
import { useHousekeeping } from "@/hooks/useHousekeeping";
import {
  groupByFolder,
  groupByHorizon,
  isSnoozed,
  sortByDue,
  type TaskGroup,
} from "@/lib/backlog";
import { ArchiveDialog } from "@/components/backlog/archive-dialog";
import { WontDoDialog } from "@/components/metacognition/wont-do-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { TaskCardContent } from "@/components/kanban/task-card-content";
import { TaskContextMenu } from "@/components/kanban/task-context-menu";
import { matchesChannelFilter, useChannelFilter } from "@/lib/channel-filter";
import { useTasksDnd } from "@/lib/dnd/tasks-dnd-context";
import { cn } from "@/lib/utils";
import { Button, ScrollArea, Skeleton } from "@/components/ui";
import { AddTaskModal } from "@/components/kanban/add-task-modal.lazy";
import { TaskModal } from "@/components/kanban/task-modal.lazy";
import { CleanUpBacklogModal } from "@/components/backlog/clean-up-backlog-modal";

type BacklogView = "list" | "horizon" | "folder" | "due";
const VIEW_LABELS: Record<BacklogView, string> = {
  list: "직접 정렬",
  horizon: "시기별",
  folder: "폴더별",
  due: "마감일별",
};
const VIEW_KEY = "open-sunsama:backlog-view";

function readView(): BacklogView {
  try {
    const v = localStorage.getItem(VIEW_KEY);
    if (v === "horizon" || v === "folder" || v === "due" || v === "list") return v;
  } catch {
    // Falls back to the manual order.
  }
  return "list";
}

/** A group heading that tasks can be dropped on to file them there. */
function GroupHeader({
  group,
  patch,
  onDelete,
}: {
  group: TaskGroup;
  patch: Record<string, unknown>;
  onDelete?: () => void;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `backlog-group:${group.key}`,
    data: { type: "backlog-group", patch },
  });
  return (
    <div
      ref={setNodeRef}
      data-testid={`backlog-group-${group.key}`}
      className={cn(
        "group/header flex items-center justify-between rounded px-1 py-1 text-xs font-medium text-muted-foreground",
        isOver && "bg-primary/10 text-foreground"
      )}
    >
      <span>
        {group.label} <span className="font-normal">{group.tasks.length}</span>
      </span>
      {onDelete && (
        <button
          type="button"
          onClick={onDelete}
          className="hidden text-[11px] hover:text-destructive group-hover/header:block"
        >
          삭제
        </button>
      )}
    </div>
  );
}

/**
 * The backlog (tasks without a date) as the content of a side panel: a drop
 * target for unscheduling, a sortable list, and add / clean-up actions.
 */
export function BacklogPanel({ className }: { className?: string }) {
  const [isAddModalOpen, setIsAddModalOpen] = React.useState(false);
  const [isCleanupOpen, setIsCleanupOpen] = React.useState(false);
  const [selectedTask, setSelectedTask] = React.useState<Task | null>(null);
  const [isArchiveOpen, setIsArchiveOpen] = React.useState(false);
  const [isWontDoOpen, setIsWontDoOpen] = React.useState(false);
  const [view, setViewState] = React.useState<BacklogView>(readView);
  const setView = (v: BacklogView) => {
    setViewState(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      // The choice then lasts until reload.
    }
  };
  useHousekeeping();
  const { data: folders = [] } = useBacklogFolders();
  const createFolder = useCreateBacklogFolder();
  const deleteFolder = useDeleteBacklogFolder();
  const { data: archivedTasks } = useTasks({ archived: "true", limit: 200 });

  // Use high limit to ensure we get all backlog tasks (API default is 50)
  const BACKLOG_LIMIT = 500;
  const { data: tasks, isLoading } = useTasks({
    backlog: true,
    limit: BACKLOG_LIMIT,
  });
  const { activeTask, isDragging } = useTasksDnd();
  const { selected: channelFilter } = useChannelFilter();

  // If we hit exactly the limit, there may be more tasks than shown
  const maybeTruncated = (tasks?.length ?? 0) >= BACKLOG_LIMIT;

  // Make backlog a drop target for unscheduling tasks
  const { setNodeRef, isOver } = useDroppable({
    id: "backlog",
    data: {
      type: "column",
      date: null, // null = unscheduled/backlog
    },
  });

  // Separate pending and completed tasks
  // CRITICAL: Preserve the actively dragged task to prevent removeChild DOM errors
  const { pendingTasks, completedTasks } = React.useMemo(() => {
    const todayStr = format(new Date(), "yyyy-MM-dd");
    const all = (tasks ?? []).filter(
      (t) =>
        matchesChannelFilter(t.channelId, channelFilter) &&
        !isSnoozed(t, todayStr)
    );
    let pending = all
      .filter((task) => !task.completedAt)
      .sort((a, b) => a.position - b.position);
    if (view === "due") pending = sortByDue(pending);
    const completed = all.filter((task) => task.completedAt);

    // If dragging a backlog task, ensure it stays in the list
    if (isDragging && activeTask && activeTask.scheduledDate === null) {
      const isIncluded = pending.some((t) => t.id === activeTask.id);
      if (!isIncluded) {
        pending = [...pending, activeTask];
      }
    }

    return { pendingTasks: pending, completedTasks: completed };
  }, [tasks, isDragging, activeTask, channelFilter, view]);

  const snoozedCount = (tasks ?? []).filter(
    (t) => !t.completedAt && isSnoozed(t, format(new Date(), "yyyy-MM-dd"))
  ).length;

  const groups = React.useMemo(() => {
    if (view === "horizon") return groupByHorizon(pendingTasks);
    if (view === "folder") return groupByFolder(pendingTasks, folders);
    return null;
  }, [view, pendingTasks, folders]);

  return (
    <div
      ref={setNodeRef}
      aria-label="백로그"
      className={cn(
        "relative flex h-full flex-col",
        isOver && "ring-1 ring-inset ring-primary/30",
        className
      )}
    >
      {/* Drop feedback when a task is dragged over the backlog */}
      {isOver && <div className="pointer-events-none absolute inset-0 z-10 bg-primary/5" />}

      {/* Header */}
      <div className="flex h-12 flex-shrink-0 items-center justify-between px-3">
        <div className="flex items-center gap-1.5">
          <span className="text-sm font-semibold">백로그</span>
          {pendingTasks.length > 0 && (
            <span className="text-xs text-muted-foreground">
              {pendingTasks.length}
            </span>
          )}
        </div>
        <div className="flex items-center gap-0.5">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon-xs"
                className="h-7 w-7 text-muted-foreground"
                title={`보기: ${VIEW_LABELS[view]}`}
                aria-label="백로그 보기"
              >
                <ListFilter className="h-3.5 w-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuRadioGroup value={view} onValueChange={(v) => setView(v as BacklogView)}>
                {(Object.keys(VIEW_LABELS) as BacklogView[]).map((v) => (
                  <DropdownMenuRadioItem key={v} value={v}>
                    {VIEW_LABELS[v]}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button
            variant="ghost"
            size="icon-xs"
            className="h-7 w-7 text-muted-foreground"
            onClick={() => {
              const name = window.prompt("폴더 이름");
              if (name?.trim()) {
                createFolder.mutate(name.trim());
                setView("folder");
              }
            }}
            title="폴더 추가"
            aria-label="폴더 추가"
          >
            <FolderPlus className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon-xs"
            className="relative h-7 w-7 text-muted-foreground"
            onClick={() => setIsArchiveOpen(true)}
            title="보관함"
            aria-label="보관함"
          >
            <Archive className="h-3.5 w-3.5" />
            {(archivedTasks?.length ?? 0) > 0 && (
              <span
                data-testid="archive-count"
                className="absolute -right-0.5 -top-0.5 rounded-full bg-muted px-1 text-[9px] leading-3 text-foreground"
              >
                {archivedTasks!.length}
              </span>
            )}
          </Button>
          <Button
            variant="ghost"
            size="icon-xs"
            className="h-7 w-7 text-muted-foreground"
            onClick={() => setIsWontDoOpen(true)}
            title="Won't do"
            aria-label="Won't do 목록"
          >
            <Ban className="h-3.5 w-3.5" />
          </Button>
          {pendingTasks.length > 0 && (
            <Button
              variant="ghost"
              size="icon-xs"
              className="h-7 w-7 text-muted-foreground"
              onClick={() => setIsCleanupOpen(true)}
              title="백로그 정리"
            >
              <Eraser className="h-3.5 w-3.5" />
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon-xs"
            className="h-7 w-7 text-muted-foreground"
            onClick={() => setIsAddModalOpen(true)}
            title="백로그에 할 일 추가"
          >
            <Plus className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Task List */}
      <ScrollArea className="flex-1">
        <div className="space-y-2 px-2 pb-3">
          {isLoading ? (
            <div className="space-y-2 p-1">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full rounded-md" />
              ))}
            </div>
          ) : pendingTasks.length === 0 && completedTasks.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <p className="text-sm text-muted-foreground">
                배정되지 않은 할 일이 없어요
              </p>
              <p className="text-xs text-muted-foreground/70 mt-1">
                카드를 여기로 끌어오면 날짜에서 빼요
              </p>
            </div>
          ) : (
            <>
              {groups ? (
                groups.map((group) => (
                  <div key={group.key} className="space-y-2">
                    <GroupHeader
                      group={group}
                      patch={
                        view === "folder"
                          ? { backlogFolderId: group.key === "none" ? null : group.key }
                          : { timeHorizon: group.key }
                      }
                      onDelete={
                        view === "folder" && group.key !== "none"
                          ? () => deleteFolder.mutate(group.key)
                          : undefined
                      }
                    />
                    <SortableContext
                      items={group.tasks.map((t) => t.id)}
                      strategy={verticalListSortingStrategy}
                    >
                      {group.tasks.map((task) => (
                        <SortableBacklogTaskCard
                          key={task.id}
                          task={task}
                          onSelect={() => setSelectedTask(task)}
                        />
                      ))}
                    </SortableContext>
                  </div>
                ))
              ) : (
                <SortableContext
                  items={pendingTasks.map((t) => t.id)}
                  strategy={verticalListSortingStrategy}
                >
                  {pendingTasks.map((task) => (
                    <SortableBacklogTaskCard
                      key={task.id}
                      task={task}
                      onSelect={() => setSelectedTask(task)}
                    />
                  ))}
                </SortableContext>
              )}

              {snoozedCount > 0 && (
                <p className="px-1 pt-2 text-[11px] text-muted-foreground" data-testid="snoozed-count">
                  {snoozedCount} snoozed
                </p>
              )}

              {/* Completed Tasks in Backlog */}
              {completedTasks.length > 0 && (
                <div className="mt-4">
                  <p className="text-xs font-medium text-muted-foreground mb-2 px-1">
                    Completed ({completedTasks.length})
                  </p>
                  <div className="space-y-2">
                    {completedTasks.map((task) => (
                      <BacklogTaskCard
                        key={task.id}
                        task={task}
                        onSelect={() => setSelectedTask(task)}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* Truncation warning */}
              {maybeTruncated && (
                <p className="px-2 pt-3 text-center text-xs text-amber-600 dark:text-amber-400">
                  처음 {BACKLOG_LIMIT}개만 표시해요. 일부 할 일이 숨겨져 있을 수 있어요.
                </p>
              )}
            </>
          )}
        </div>
      </ScrollArea>

      <AddTaskModal
        open={isAddModalOpen}
        onOpenChange={setIsAddModalOpen}
        scheduledDate={null}
      />
      <ArchiveDialog open={isArchiveOpen} onOpenChange={setIsArchiveOpen} />
      <WontDoDialog open={isWontDoOpen} onOpenChange={setIsWontDoOpen} />
      <CleanUpBacklogModal
        open={isCleanupOpen}
        onOpenChange={setIsCleanupOpen}
      />
      <TaskModal
        task={selectedTask}
        open={selectedTask !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedTask(null);
        }}
      />
    </div>
  );
}

interface SortableBacklogTaskCardProps {
  task: Task;
  onSelect: () => void;
}

/**
 * Sortable backlog task card that supports:
 * - Reordering within the backlog (drag to reorder)
 * - Dragging to kanban day columns (to schedule)
 * - Dragging to calendar view (to create time blocks)
 */
function SortableBacklogTaskCard({
  task,
  onSelect,
}: SortableBacklogTaskCardProps) {
  const completeTask = useCompleteTask();
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
    isOver,
    active,
    index,
  } = useSortable({
    id: task.id,
    data: {
      type: "task",
      task,
      columnId: "backlog", // Fix: Must set columnId for consistent drag handler logic
      source: "backlog",
    },
  });

  // Determine if we should show a drop indicator
  const showIndicator = isOver && active?.id !== task.id;

  // Determine indicator position based on where the item will be inserted
  // Improved logic that works for both same-column and cross-column drags
  const activeColumn = active?.data?.current?.columnId;
  const currentColumn = "backlog";
  const isCrossColumnDrag = activeColumn !== currentColumn;

  let showDropIndicatorAbove = false;
  let showDropIndicatorBelow = false;

  if (showIndicator) {
    if (isCrossColumnDrag) {
      // Cross-column inserts happen before the hovered task.
      showDropIndicatorAbove = true;
    } else {
      // For same-column drags, use index-based logic
      const activeIndex = active?.data?.current?.sortable?.index ?? -1;
      showDropIndicatorAbove = activeIndex > index;
      showDropIndicatorBelow = activeIndex < index && activeIndex !== -1;
    }
  }

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const onTaskClick = () => onSelect();

  return (
    <TaskContextMenu task={task} onEdit={onTaskClick}>
      <div
        ref={setNodeRef}
        style={style}
        {...attributes}
        {...listeners}
        className={cn("relative", isDragging && "opacity-30 z-50")}
      >
        {/* Drop indicator line - above */}
        {showDropIndicatorAbove && (
          <div className="absolute -top-0.5 left-0 right-0 h-0.5 bg-primary rounded-full z-10" />
        )}

        <TaskCardContent
          task={task}
          isCompleted={!!task.completedAt}
          isHovered={false}
          onToggleComplete={(e) => {
            e.stopPropagation();
            completeTask.mutate({ id: task.id, completed: !task.completedAt });
          }}
          onClick={onTaskClick}
          onHoverChange={() => {}}
        />

        {/* Drop indicator line - below */}
        {showDropIndicatorBelow && (
          <div className="absolute -bottom-0.5 left-0 right-0 h-0.5 bg-primary rounded-full z-10" />
        )}
      </div>
    </TaskContextMenu>
  );
}

interface BacklogTaskCardProps {
  task: Task;
  onSelect: () => void;
}

/**
 * Non-sortable backlog task card for completed tasks.
 * Has muted/lighter styling to indicate completion.
 */
function BacklogTaskCard({ task, onSelect }: BacklogTaskCardProps) {
  const completeTask = useCompleteTask();

  const onTaskClick = () => onSelect();

  return (
    <TaskContextMenu task={task} onEdit={onTaskClick}>
      <div>
        <TaskCardContent
          task={task}
          isCompleted={!!task.completedAt}
          isHovered={false}
          onToggleComplete={(e) => {
            e.stopPropagation();
            completeTask.mutate({ id: task.id, completed: !task.completedAt });
          }}
          onClick={onTaskClick}
          onHoverChange={() => {}}
        />
      </div>
    </TaskContextMenu>
  );
}
