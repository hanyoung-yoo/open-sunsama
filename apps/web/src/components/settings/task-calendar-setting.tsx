import type { UserPreferences } from "@open-sunsama/types";
import { useAuth } from "@/hooks/useAuth";
import { useCalendars } from "@/hooks/useCalendars";
import { DEFAULT_PREFERENCES } from "@/lib/themes";
import { toast } from "@/hooks/use-toast";

/** Pick the calendar that timeboxes are written to as events. */
export function TaskCalendarSetting() {
  const { user, updateUser } = useAuth();
  const { data: calendars = [] } = useCalendars();
  const writable = calendars.filter((c) => !c.isReadOnly);
  if (writable.length === 0) return null;
  const value = user?.preferences?.taskCalendarId ?? "";
  const save = (taskCalendarId: string | null) => {
    const merged: UserPreferences = { ...DEFAULT_PREFERENCES, ...(user?.preferences ?? {}), taskCalendarId };
    void updateUser({ preferences: merged }).catch(() =>
      toast({ title: "Couldn't save settings", variant: "destructive" })
    );
  };
  return (
    <div className="rounded-lg border p-4" data-testid="task-calendar-setting">
      <p className="text-sm font-medium">Write timeboxes to a calendar</p>
      <p className="mb-2 text-xs text-muted-foreground">
        New timeboxes also appear there as events, and follow when you move or delete them.
      </p>
      <select
        value={value}
        onChange={(e) => save(e.target.value || null)}
        aria-label="Task calendar"
        className="h-9 w-full rounded-md border bg-background px-2 text-sm"
      >
        <option value="">Don’t write to a calendar</option>
        {writable.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
    </div>
  );
}
