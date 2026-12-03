import type { UserPreferences } from "@open-sunsama/types";
import { useAuth } from "@/hooks/useAuth";
import { useCalendars } from "@/hooks/useCalendars";
import { DEFAULT_PREFERENCES } from "@/lib/themes";
import { toast } from "@/hooks/use-toast";

/**
 * The fallback calendar timeboxes are written to (preferences.taskCalendarId).
 * Shared by the dropdown below and the "할 일" button on each calendar row.
 */
export function useTaskCalendarPreference() {
  const { user, updateUser } = useAuth();
  const taskCalendarId = user?.preferences?.taskCalendarId ?? null;
  const setTaskCalendarId = (next: string | null) => {
    const merged: UserPreferences = { ...DEFAULT_PREFERENCES, ...(user?.preferences ?? {}), taskCalendarId: next };
    void updateUser({ preferences: merged }).catch(() =>
      toast({ title: "설정을 저장하지 못했어요", variant: "destructive" })
    );
  };
  return { taskCalendarId, setTaskCalendarId };
}

/** Pick the calendar that timeboxes are written to as events. */
export function TaskCalendarSetting() {
  const { taskCalendarId, setTaskCalendarId: save } = useTaskCalendarPreference();
  const { data: calendars = [] } = useCalendars();
  const writable = calendars.filter((c) => !c.isReadOnly);
  if (writable.length === 0) return null;
  const value = taskCalendarId ?? "";
  return (
    <div className="rounded-lg border p-4" data-testid="task-calendar-setting">
      <p className="text-sm font-medium">타임블록을 캘린더에 쓰기</p>
      <p className="mb-2 text-xs text-muted-foreground">
        새 타임블록이 일정으로도 나타나고, 옮기거나 삭제하면 함께 따라가요.
        채널과 연결된 캘린더가 있으면 그 캘린더에 먼저 씁니다.
      </p>
      <p className="mb-1 text-xs font-medium">기본값(연결 없는 채널용)</p>
      <select
        value={value}
        onChange={(e) => save(e.target.value || null)}
        aria-label="할 일 캘린더"
        className="h-9 w-full rounded-md border bg-background px-2 text-sm"
      >
        <option value="">캘린더에 쓰지 않음</option>
        {writable.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
    </div>
  );
}
