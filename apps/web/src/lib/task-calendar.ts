/** The calendar timeboxes are written to, read from the cached user (null = don't write). */
export function getTaskCalendarId(): string | null {
  try {
    const raw = localStorage.getItem("open_sunsama_user");
    if (!raw) return null;
    const id = (JSON.parse(raw) as { preferences?: { taskCalendarId?: string | null } }).preferences?.taskCalendarId;
    return id ?? null;
  } catch {
    return null;
  }
}

/** The calendar fields the choice depends on. */
export interface CalendarChoice {
  id: string;
  isEnabled?: boolean;
  isReadOnly: boolean;
  defaultChannelId?: string | null;
}

/**
 * Which calendar a timebox is written to: the active, writable calendar linked
 * to the task's channel (calendars.default_channel_id) first, then the default
 * from settings, otherwise none (null = don't write).
 */
export function selectTaskCalendarId(args: {
  taskChannelId: string | null | undefined;
  calendars: CalendarChoice[];
  defaultCalendarId: string | null | undefined;
}): string | null {
  const { taskChannelId, calendars, defaultCalendarId } = args;
  if (taskChannelId) {
    const linked = calendars.find(
      (c) => c.isEnabled !== false && !c.isReadOnly && c.defaultChannelId === taskChannelId
    );
    if (linked) return linked.id;
  }
  return defaultCalendarId ?? null;
}
