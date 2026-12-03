/**
 * Task-specific commands for the command palette
 * These are shown when a task is hovered
 */
import type { Command } from "./commands";

export const TASK_COMMANDS: Command[] = [
  {
    id: "complete-task",
    title: "할 일 완료",
    shortcut: "C",
    category: "actions",
    keywords: ["complete", "done", "finish", "check", "mark", "완료", "끝"],
    icon: "CheckCircle2",
    requiresHoveredTask: true,
    priority: 0,
    action: (ctx) => {
      if (ctx.hoveredTask) {
        ctx.completeTask(ctx.hoveredTask.id);
        ctx.closeSearch();
      }
    },
  },
  {
    id: "defer-next-week",
    title: "다음 주로 미루기",
    shortcut: "⇧Z",
    category: "actions",
    keywords: ["defer", "postpone", "next week", "later", "delay", "미루기", "다음 주"],
    icon: "CalendarClock",
    requiresHoveredTask: true,
    priority: 1,
    action: (ctx) => {
      if (ctx.hoveredTask) {
        // Calculate next Monday
        const today = new Date();
        const dayOfWeek = today.getDay();
        const daysUntilMonday = dayOfWeek === 0 ? 1 : 8 - dayOfWeek;
        const nextMonday = new Date(today);
        nextMonday.setDate(today.getDate() + daysUntilMonday);
        const dateStr = nextMonday.toISOString().split("T")[0]!;
        ctx.deferTask(ctx.hoveredTask.id, dateStr);
        ctx.closeSearch();
      }
    },
  },
  {
    id: "move-to-backlog",
    title: "백로그로 이동",
    shortcut: "Z",
    category: "actions",
    keywords: ["backlog", "unschedule", "remove date", "inbox", "백로그", "인박스"],
    icon: "Inbox",
    requiresHoveredTask: true,
    priority: 2,
    action: (ctx) => {
      if (ctx.hoveredTask) {
        ctx.deferTask(ctx.hoveredTask.id, null);
        ctx.closeSearch();
      }
    },
  },
  {
    id: "add-to-calendar",
    title: "캘린더에 추가",
    shortcut: "X",
    category: "actions",
    keywords: ["schedule", "calendar", "time block", "plan", "캘린더", "타임블록", "일정"],
    icon: "CalendarPlus",
    requiresHoveredTask: true,
    priority: 3,
    action: (ctx) => {
      if (ctx.hoveredTask) {
        ctx.scheduleTask(ctx.hoveredTask.id);
        ctx.closeSearch();
      }
    },
  },
  {
    id: "duplicate-task",
    title: "할 일 복제",
    shortcut: "⌘D",
    category: "actions",
    keywords: ["duplicate", "copy", "clone", "복제", "복사"],
    icon: "Copy",
    requiresHoveredTask: true,
    priority: 4,
    action: (ctx) => {
      if (ctx.hoveredTask) {
        ctx.duplicateTask(ctx.hoveredTask);
        ctx.closeSearch();
      }
    },
  },
  {
    id: "delete-task-cmd",
    title: "할 일 삭제",
    shortcut: "⌘⌫",
    category: "actions",
    keywords: ["delete", "remove", "trash", "discard", "삭제", "제거"],
    icon: "Trash2",
    requiresHoveredTask: true,
    priority: 5,
    action: (ctx) => {
      if (ctx.hoveredTask) {
        ctx.deleteTask(ctx.hoveredTask.id);
        ctx.closeSearch();
      }
    },
  },
];
