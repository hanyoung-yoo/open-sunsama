import type { Task } from "@open-sunsama/types";
import type { CurrentView } from "@/lib/route-utils";
import type { ThemeMode } from "@/lib/themes";

export interface Command {
  id: string;
  title: string;
  shortcut?: string; // Display string like "⌘K"
  category: "navigation" | "actions" | "settings";
  keywords: string[]; // For fuzzy search matching
  icon: string; // Lucide icon name
  action: (ctx: CommandContext) => void;
  requiresHoveredTask?: boolean; // Only show when task is hovered
  showInViews?: CurrentView[]; // View-specific commands
  priority?: number; // Lower = more prominent (0-100, default 50)
}

// Navigate function type from TanStack Router
type NavigateFn = (options: { to: string; search?: Record<string, string> }) => void;

export interface CommandContext {
  // Navigation & UI
  navigate: NavigateFn;
  setThemeMode: (mode: ThemeMode) => void;
  currentThemeMode: ThemeMode;
  openAddTask: () => void;
  openShortcuts: () => void;
  openImportTask: () => void;
  closeSearch: () => void;

  // Context awareness
  hoveredTask: Task | null;
  currentView: CurrentView;

  // Task actions
  completeTask: (id: string) => void;
  deleteTask: (id: string) => void;
  duplicateTask: (task: Task) => void;
  deferTask: (id: string, date: string | null) => void;
  scheduleTask: (id: string) => void;
}

export const COMMANDS: Command[] = [
  // Actions (most useful first)
  {
    id: "add-task",
    title: "새 할 일 추가",
    shortcut: "A",
    category: "actions",
    keywords: ["add", "create", "new", "task", "추가", "새", "할 일"],
    icon: "Plus",
    priority: 1,
    action: (ctx) => {
      ctx.closeSearch();
      ctx.openAddTask();
    },
  },
  {
    id: "shortcuts",
    title: "단축키",
    shortcut: "?",
    category: "actions",
    keywords: ["shortcuts", "keyboard", "help", "keys", "hotkeys", "단축키", "도움말"],
    icon: "Keyboard",
    priority: 2,
    action: (ctx) => {
      ctx.closeSearch();
      ctx.openShortcuts();
    },
  },

  {
    id: "import-task",
    title: "링크에서 할 일 가져오기",
    category: "actions",
    keywords: ["import", "link", "paste", "todoist", "integration", "source", "가져오기", "링크"],
    icon: "Download",
    priority: 3,
    action: (ctx) => {
      ctx.closeSearch();
      ctx.openImportTask();
    },
  },

  // Navigation
  {
    id: "tasks",
    title: "할 일",
    category: "navigation",
    keywords: ["tasks", "board", "kanban", "home", "today", "할 일", "보드", "오늘", "홈"],
    icon: "CheckSquare",
    priority: 10,
    action: (ctx) => {
      ctx.navigate({ to: "/app" });
      ctx.closeSearch();
    },
  },
  {
    id: "calendar",
    title: "캘린더",
    category: "navigation",
    keywords: ["calendar", "timeline", "schedule", "time", "blocks", "캘린더", "일정", "타임블록"],
    icon: "Calendar",
    priority: 11,
    action: (ctx) => {
      ctx.navigate({ to: "/app/calendar" });
      ctx.closeSearch();
    },
  },
  {
    id: "tasks-list",
    title: "모든 할 일",
    category: "navigation",
    keywords: ["all", "tasks", "list", "view", "manage", "전체", "목록", "모든"],
    icon: "List",
    priority: 12,
    action: (ctx) => {
      ctx.navigate({ to: "/app/tasks" });
      ctx.closeSearch();
    },
  },
  {
    id: "settings",
    title: "설정",
    category: "navigation",
    keywords: ["settings", "preferences", "config", "account", "설정", "계정"],
    icon: "Settings",
    priority: 20,
    action: (ctx) => {
      ctx.navigate({ to: "/app/settings" });
      ctx.closeSearch();
    },
  },

  // Theme (lower priority, revealed by search)
  {
    id: "theme-light",
    title: "라이트 모드",
    category: "settings",
    keywords: ["theme", "light", "mode", "appearance", "bright", "테마", "라이트", "밝게"],
    icon: "Sun",
    priority: 30,
    action: (ctx) => {
      ctx.setThemeMode("light");
      ctx.closeSearch();
    },
  },
  {
    id: "theme-dark",
    title: "다크 모드",
    category: "settings",
    keywords: ["theme", "dark", "mode", "appearance", "night", "테마", "다크", "어둡게"],
    icon: "Moon",
    priority: 31,
    action: (ctx) => {
      ctx.setThemeMode("dark");
      ctx.closeSearch();
    },
  },
  {
    id: "theme-system",
    title: "시스템 테마",
    category: "settings",
    keywords: ["theme", "system", "auto", "mode", "테마", "시스템", "자동"],
    icon: "Monitor",
    priority: 32,
    action: (ctx) => {
      ctx.setThemeMode("system");
      ctx.closeSearch();
    },
  },
];

// Fuzzy filter commands based on query
export function filterCommands(commands: Command[], query: string): Command[] {
  if (!query.trim()) return commands;
  const lowerQuery = query.toLowerCase();
  return commands.filter(
    (cmd) =>
      cmd.title.toLowerCase().includes(lowerQuery) ||
      cmd.keywords.some((k) => k.includes(lowerQuery))
  );
}
