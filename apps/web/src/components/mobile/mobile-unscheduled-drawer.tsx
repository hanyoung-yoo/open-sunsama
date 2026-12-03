import * as React from "react";
import { Plus, Check, X } from "lucide-react";
import type { Task } from "@open-sunsama/types";
import { useCreateTask, useCompleteTask } from "@/hooks";
import {
  Button,
  Input,
  ScrollArea,
  Skeleton,
  SheetClose,
  SheetHeader,
  SheetTitle,
} from "@/components/ui";
import { cn } from "@/lib/utils";
import { TaskCardContent } from "@/components/kanban/task-card-content";
import { TaskContextMenu } from "@/components/kanban/task-context-menu";
import { NO_TOUCH_CALLOUT_STYLE, suppressTouchContextMenu } from "./use-mobile-touch-drag";
import type { MobileTaskDrag } from "./use-mobile-task-drag";
import { drawerTaskCount, type DrawerSection } from "@/lib/drawer-tasks";

// ============================================================================
// 미배정 할 일 Drawer
// ============================================================================

interface UnscheduledTasksDrawerProps {
  /** One section per day on screen, then 날짜 없음 (see lib/drawer-tasks). */
  sections: DrawerSection[];
  isLoading: boolean;
  onTaskClick?: (task: Task) => void;
  /** Long press a task to drag it onto the calendar. */
  taskDrag?: MobileTaskDrag;
}

export function UnscheduledTasksDrawer({
  sections,
  isLoading,
  onTaskClick,
  taskDrag,
}: UnscheduledTasksDrawerProps) {
  const count = drawerTaskCount(sections);
  const [newTaskTitle, setNewTaskTitle] = React.useState("");
  const [isAddingTask, setIsAddingTask] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const createTask = useCreateTask();
  const completeTask = useCompleteTask();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;

    await createTask.mutateAsync({
      title: newTaskTitle.trim(),
    });

    setNewTaskTitle("");
    setIsAddingTask(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      setNewTaskTitle("");
      setIsAddingTask(false);
    }
  };

  React.useEffect(() => {
    if (isAddingTask && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isAddingTask]);

  return (
    <>
      {/* Header */}
      <SheetHeader className="border-b py-3 pl-4 pr-2 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <SheetTitle className="text-lg">미배정 할 일</SheetTitle>
            <p className="text-sm text-muted-foreground">
              {count}개
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              className="h-11 w-11"
              onClick={() => setIsAddingTask(true)}
            >
              <Plus className="h-5 w-5" />
              <span className="sr-only">할 일 추가</span>
            </Button>
            <SheetClose asChild>
              <Button variant="ghost" size="icon" className="h-11 w-11">
                <X className="h-5 w-5" />
                <span className="sr-only">닫기</span>
              </Button>
            </SheetClose>
          </div>
        </div>
      </SheetHeader>

      {/* Quick Add Form */}
      {isAddingTask && (
        <form onSubmit={handleSubmit} className="border-b p-4 shrink-0">
          <Input
            ref={inputRef}
            value={newTaskTitle}
            onChange={(e) => setNewTaskTitle(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="무엇을 해야 하나요?"
            className="mb-3 h-12 text-base"
          />
          <div className="flex gap-2">
            <Button
              type="submit"
              className="h-11 flex-1"
              disabled={!newTaskTitle.trim() || createTask.isPending}
            >
              {createTask.isPending ? "추가 중..." : "할 일 추가"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-11"
              onClick={() => {
                setNewTaskTitle("");
                setIsAddingTask(false);
              }}
            >
취소
            </Button>
          </div>
        </form>
      )}

      {/* Task List */}
      <ScrollArea className="flex-1">
        <div className="p-3">
          {isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-20 w-full rounded-lg" />
              ))}
            </div>
          ) : count === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <div className="mb-4 rounded-full bg-muted p-4">
                <Check className="h-8 w-8 text-muted-foreground" />
              </div>
              <p className="text-base font-medium">모두 배정했어요!</p>
              <p className="text-sm text-muted-foreground mt-1">
                화면에 보이는 날짜와 날짜 없는 할 일 중 미배정이 없어요
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {sections.map((section) => (
                <section key={section.date ?? "undated"} aria-label={section.label}>
                  <h3 className="mb-1.5 flex items-baseline gap-1.5 whitespace-nowrap px-1 text-xs font-semibold text-muted-foreground">
                    {section.label}
                    <span className="font-normal tabular-nums">{section.tasks.length}</span>
                  </h3>
                  {section.tasks.length === 0 ? (
                    <p className="px-1 text-xs text-muted-foreground/70">미배정 할 일 없음</p>
                  ) : (
                    <div className="space-y-2">
                      {section.tasks.map((task) => (
                        <MobileUnscheduledTaskCard
                          key={task.id}
                          task={task}
                          onTaskClick={onTaskClick}
                          taskDrag={taskDrag}
                          onToggleComplete={(completed) =>
                            completeTask.mutate({ id: task.id, completed })
                          }
                        />
                      ))}
                    </div>
                  )}
                </section>
              ))}
            </div>
          )}
        </div>
      </ScrollArea>

      {/* Footer hint */}
      {!isLoading && count > 0 && (
        <div className="border-t p-3 shrink-0">
          <p className="text-xs text-center text-muted-foreground">
            {taskDrag
              ? "탭하면 상세, 길게 눌러 캘린더로 끌어 놓을 수 있어요"
              : "할 일을 탭하면 상세를 볼 수 있어요"}
          </p>
        </div>
      )}
    </>
  );
}

// ============================================================================
// Mobile Unscheduled Task Card
// ============================================================================

interface MobileUnscheduledTaskCardProps {
  task: Task;
  onTaskClick?: (task: Task) => void;
  onToggleComplete: (completed: boolean) => void;
  taskDrag?: MobileTaskDrag;
}

function MobileUnscheduledTaskCard({
  task,
  onTaskClick,
  onToggleComplete,
  taskDrag,
}: MobileUnscheduledTaskCardProps) {
  const dragging = taskDrag?.drag?.task.id === task.id;
  return (
    <TaskContextMenu task={task} onEdit={() => onTaskClick?.(task)}>
      <div
        className={cn("cursor-pointer transition-opacity", dragging && "opacity-40")}
        // A long press drags the task instead of opening the touch menu.
        {...(taskDrag ? suppressTouchContextMenu : {})}
        style={taskDrag ? NO_TOUCH_CALLOUT_STYLE : undefined}
        onTouchStart={taskDrag ? (e) => taskDrag.handleTouchStart(task, e) : undefined}
        onTouchMove={taskDrag?.handleTouchMove}
        onTouchEnd={taskDrag?.handleTouchEnd}
        onTouchCancel={taskDrag?.handleTouchEnd}
        onClickCapture={(e) => {
          // The click that ends a drag doesn't open the task or tick it.
          if (taskDrag?.shouldSuppressClick()) {
            e.stopPropagation();
            e.preventDefault();
          }
        }}
      >
        <TaskCardContent
          task={task}
          isCompleted={!!task.completedAt}
          isHovered={false}
          onToggleComplete={(e) => {
            e.stopPropagation();
            onToggleComplete(!task.completedAt);
          }}
          onClick={() => onTaskClick?.(task)}
          onHoverChange={() => {}}
        />
      </div>
    </TaskContextMenu>
  );
}
