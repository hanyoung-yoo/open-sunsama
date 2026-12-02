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
