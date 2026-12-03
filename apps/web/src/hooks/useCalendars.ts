import { queueEventTimes, shouldQueueEdit } from "@/lib/offline-queue";
import { useQuery, useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type {
  CalendarAccount,
  Calendar,
  CalendarEvent,
  CalendarRsvpResponse,
  ConnectCalDavRequest,
  UpdateCalendarRequest,
} from "@open-sunsama/types";
import { isApiError } from "@open-sunsama/api-client";
import { getApiClient } from "@/lib/api";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { isDeclined } from "@/lib/declined-event";
import { calendarKeys } from "@/lib/query-keys";
import { placeMovedEvent } from "@/lib/carry-drag";
import { isDesktop } from "@/lib/desktop";
import { trackGoal } from "@/lib/analytics";
import { useChannelMap } from "@/hooks/useChannels";
import { withChannelEventColors } from "@/lib/channel-colors";

/**
 * Map a write-back API error into a human-readable {title, description}
 * pair. The server already produces clean message strings for known
 * codes (EVENT_OUT_OF_SYNC, PROVIDER_AUTH_FAILED, etc.); this helper
 * just gives them friendlier titles and falls back to generic for
 * unknown errors.
 */
function describeWriteBackError(error: unknown, action: "update" | "delete" | "create"): { title: string; description: string } {
  const verb = action === "update" ? "수정" : action === "delete" ? "삭제" : "생성";
  if (isApiError(error)) {
    if (error.code === "EVENT_OUT_OF_SYNC" || error.code === "CALENDAR_OUT_OF_SYNC") {
      return {
        title: "일정이 동기화되지 않았어요",
        description: error.message,
      };
    }
    if (error.code === "PROVIDER_AUTH_FAILED") {
      return {
        title: "캘린더를 다시 연결하세요",
        description: error.message,
      };
    }
    if (error.code === "PROVIDER_READ_ONLY" || error.code === "CALENDAR_READ_ONLY") {
      return {
        title: "읽기 전용 캘린더",
        description: error.message,
      };
    }
    return {
      title: `일정을 ${verb}하지 못했어요`,
      description: error.message,
    };
  }
  return {
    title: `일정을 ${verb}하지 못했어요`,
    description: error instanceof Error ? error.message : `${verb}할 수 없어요.`,
  };
}

// Canonical key factory lives in lib/query-keys; re-exported for callers.
export { calendarKeys };

/**
 * Fetch all connected calendar accounts
 */
export function useCalendarAccounts() {
  return useQuery({
    queryKey: calendarKeys.accounts(),
    queryFn: async (): Promise<CalendarAccount[]> => {
      const client = getApiClient();
      const response = await client.get<{ success: boolean; data: CalendarAccount[] }>(
        "calendar/accounts"
      );
      return response.data;
    },
    // Always fetch fresh data - important for OAuth redirect flow
    staleTime: 0,
  });
}

/**
 * API response type for calendars endpoint (grouped by account)
 */
interface CalendarsApiResponse {
  success: boolean;
  data: Array<{
    id: string;
    provider: string;
    email: string;
    isActive: boolean;
    calendars: Array<Omit<Calendar, "accountId">>;
  }>;
}

/**
 * Fetch all calendars (flattened from grouped response)
 */
export async function fetchCalendars(): Promise<Calendar[]> {
  const client = getApiClient();
  const response = await client.get<CalendarsApiResponse>("calendars");

  // Flatten the nested structure and add accountId to each calendar
  return response.data.flatMap((account) =>
    account.calendars.map((cal) => ({
      ...cal,
      accountId: account.id,
    }))
  );
}

export function useCalendars() {
  return useQuery({
    queryKey: calendarKeys.calendars(),
    queryFn: fetchCalendars,
    // Always fetch fresh data - important for OAuth redirect flow
    staleTime: 0,
  });
}

function withoutDeclined(events: CalendarEvent[]): CalendarEvent[] {
  return events.filter((event) => !isDeclined(event));
}

/**
 * Fetch calendar events for a date range. Declined meetings are left out
 * when the user turned off "Show declined events".
 */
export function useCalendarEvents(from: string, to: string, enabled = true) {
  const { user } = useAuth();
  const showDeclined = user?.preferences?.showDeclinedEvents ?? true;
  const channels = useChannelMap();

  return useQuery({
    queryKey: calendarKeys.events(from, to),
    queryFn: async (): Promise<CalendarEvent[]> => {
      const client = getApiClient();
      const response = await client.get<{ success: boolean; data: CalendarEvent[] }>(
        "calendar-events",
        { searchParams: { from, to } }
      );
      return response.data;
    },
    select: (events) =>
      withChannelEventColors(
        showDeclined ? events : withoutDeclined(events),
        channels
      ),
    enabled,
  });
}

/**
 * Disconnect a calendar account
 */
export function useDisconnectAccount() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (accountId: string): Promise<void> => {
      const client = getApiClient();
      await client.delete(`calendar/accounts/${accountId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: calendarKeys.accounts() });
      queryClient.invalidateQueries({ queryKey: calendarKeys.calendars() });

      toast({
        title: "계정 연결을 해제했어요",
        description: "캘린더 계정을 제거했어요.",
      });
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        title: "계정 연결을 해제하지 못했어요",
        description: error instanceof Error ? error.message : "알 수 없는 오류",
      });
    },
  });
}

/**
 * Trigger manual sync for a calendar account.
 *
 * Pass `{ force: true }` to wipe local events for the account's
 * calendars and re-fetch from scratch — used to recover from
 * historical attribution bugs where events landed under the wrong
 * calendar. Force is slower but always converges to a clean state.
 */
export function useSyncAccount() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      accountId,
      force = false,
    }: {
      accountId: string;
      force?: boolean;
    }): Promise<void> => {
      const client = getApiClient();
      const path = force
        ? `calendar/accounts/${accountId}/sync?force=true`
        : `calendar/accounts/${accountId}/sync`;
      await client.post(path);
    },
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: calendarKeys.accounts() });
      queryClient.invalidateQueries({ queryKey: calendarKeys.calendars() });
      // Force refetch all calendar-events queries so the just-rebuilt
      // attribution lands immediately in any open calendar view.
      queryClient.invalidateQueries({ queryKey: calendarKeys.all });

      toast({
        title: vars.force ? "초기화 후 다시 동기화를 시작했어요" : "동기화를 시작했어요",
        description: vars.force
          ? "로컬 일정을 지우고 제공업체에서 다시 가져오는 중이에요."
          : "캘린더 동기화를 시작했어요.",
      });
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        title: "동기화를 시작하지 못했어요",
        description: error instanceof Error ? error.message : "알 수 없는 오류",
      });
    },
  });
}

/**
 * Update calendar settings (enable/disable, set defaults)
 */
export function useUpdateCalendar() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      calendarId,
      data,
    }: {
      calendarId: string;
      data: UpdateCalendarRequest;
    }): Promise<Calendar> => {
      const client = getApiClient();
      const response = await client.patch<{ success: boolean; data: Calendar }>(
        `calendars/${calendarId}`,
        data
      );
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: calendarKeys.calendars() });
    },
    onError: (error) => {
      // Reuse the same friendly mapper used by the event mutations.
      // Most importantly, server 409 CALENDAR_READ_ONLY now produces
      // "읽기 전용 캘린더" + the actionable server message instead
      // of the generic "캘린더를 수정하지 못했어요".
      if (isApiError(error)) {
        if (
          error.code === "CALENDAR_READ_ONLY" ||
          error.code === "PROVIDER_READ_ONLY"
        ) {
          toast({
            variant: "destructive",
            title: "읽기 전용 캘린더",
            description: error.message,
          });
          return;
        }
      }
      toast({
        variant: "destructive",
        title: "캘린더를 수정하지 못했어요",
        description: error instanceof Error ? error.message : "알 수 없는 오류",
      });
    },
  });
}

/**
 * Connect iCloud calendar via CalDAV
 */
export function useConnectICloud() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: ConnectCalDavRequest): Promise<CalendarAccount> => {
      const client = getApiClient();
      const response = await client.post<{ success: boolean; data: CalendarAccount }>(
        "calendar/caldav/connect",
        data
      );
      return response.data;
    },
    onSuccess: () => {
      trackGoal("connect_calendar", { provider: "icloud" });
      queryClient.invalidateQueries({ queryKey: calendarKeys.accounts() });
      queryClient.invalidateQueries({ queryKey: calendarKeys.calendars() });

      toast({
        title: "iCloud를 연결했어요",
        description: "iCloud 캘린더를 연결했어요.",
      });
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        title: "iCloud를 연결하지 못했어요",
        description: error instanceof Error ? error.message : "알 수 없는 오류",
      });
    },
  });
}

/**
 * Input for useCreateCalendarEvent. The client picks which writable
 * calendar to create the event on.
 */
export interface CreateCalendarEventInput {
  calendarId: string;
  /** Same range scoping as updates — for optimistic placement. */
  rangeFrom: string;
  rangeTo: string;
  payload: {
    title: string;
    description?: string | null;
    location?: string | null;
    startTime: Date;
    endTime: Date;
    isAllDay?: boolean;
    timezone?: string | null;
    /**
     * RRULE body without `RRULE:` (`FREQ=WEEKLY`). Google calendars only.
     * The server then answers with no event: the series' instances come
     * in with the calendar sync it starts.
     */
    recurrenceRule?: string | null;
  };
}

/**
 * Create a new external calendar event. Sends to the provider first;
 * the local cache is then updated with the returned canonical event so
 * the UI shows it immediately. No optimistic insertion because we need
 * the provider's id to render the event correctly (clicks resolve to
 * the right detail sheet, etc.).
 */
export function useCreateCalendarEvent() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      calendarId,
      payload,
    }: CreateCalendarEventInput): Promise<CalendarEvent | null> => {
      const client = getApiClient();
      const body: Record<string, unknown> = {
        calendarId,
        title: payload.title,
        startTime: payload.startTime.toISOString(),
        endTime: payload.endTime.toISOString(),
      };
      if (payload.description !== undefined) body.description = payload.description;
      if (payload.location !== undefined) body.location = payload.location;
      if (payload.isAllDay !== undefined) body.isAllDay = payload.isAllDay;
      if (payload.timezone !== undefined) body.timezone = payload.timezone;
      if (payload.recurrenceRule) body.recurrenceRule = payload.recurrenceRule;
      const response = await client.post<{
        success: boolean;
        data: CalendarEvent | null;
      }>("calendar-events", body);
      return response.data;
    },
    onSuccess: (created, input) => {
      // Append to the visible-range cache so the chip appears without
      // waiting for the next refetch. If the canonical refetch lands
      // before this update is overridden, no harm done — invariant is
      // that the event ends up visible.
      const key = calendarKeys.events(input.rangeFrom, input.rangeTo);
      const previous = queryClient.getQueryData<CalendarEvent[]>(key);
      if (previous && created) {
        queryClient.setQueryData<CalendarEvent[]>(key, [...previous, created]);
      }
      // Also invalidate so any other open ranges pick it up.
      queryClient.invalidateQueries({ queryKey: calendarKeys.all });
      if (!created) {
        // A repeating event: its instances arrive with the sync the server
        // just queued. Look again once that has had time to run.
        setTimeout(
          () => queryClient.invalidateQueries({ queryKey: calendarKeys.all }),
          5_000
        );
      }
    },
    onError: (error) => {
      const { title, description } = describeWriteBackError(error, "create");
      toast({ variant: "destructive", title, description });
    },
  });
}

/**
 * Patch shape accepted by useUpdateCalendarEvent. Times are local Date
 * objects on the wire; the hook serialises them to ISO 8601.
 */
export interface UpdateCalendarEventInput {
  id: string;
  /**
   * The from/to range the event currently appears in. We use this to
   * scope the optimistic update to the right cache key. Without it the
   * update would only land after a refetch.
   */
  rangeFrom: string;
  rangeTo: string;
  patch: {
    title?: string;
    description?: string | null;
    location?: string | null;
    startTime?: Date;
    endTime?: Date;
    isAllDay?: boolean;
    timezone?: string | null;
  };
}

/** A patch that only moves or resizes the event. */
export function isTimesOnlyPatch(patch: UpdateCalendarEventInput["patch"]): boolean {
  const keys = Object.keys(patch).filter(
    (k) => patch[k as keyof typeof patch] !== undefined
  );
  return (
    !!patch.startTime &&
    !!patch.endTime &&
    keys.every((k) => k === "startTime" || k === "endTime" || k === "timezone")
  );
}

/**
 * Edit an external calendar event in place. The change is sent upstream
 * to the provider (Google, etc.) and the local cache is optimistically
 * updated so the UI reflects the new value immediately. If the upstream
 * write fails, the optimistic change is rolled back.
 */
export function useUpdateCalendarEvent() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      patch,
    }: UpdateCalendarEventInput): Promise<CalendarEvent> => {
      // A drag (times only) made offline waits in the queue; other edits
      // still need the connection.
      if (shouldQueueEdit() && isTimesOnlyPatch(patch)) {
        return queueEventTimes(queryClient, id, {
          startTime: patch.startTime!,
          endTime: patch.endTime!,
          timezone: patch.timezone,
        });
      }
      const client = getApiClient();
      const body: Record<string, unknown> = {};
      if (patch.title !== undefined) body.title = patch.title;
      if (patch.description !== undefined) body.description = patch.description;
      if (patch.location !== undefined) body.location = patch.location;
      if (patch.startTime !== undefined) {
        body.startTime = patch.startTime.toISOString();
      }
      if (patch.endTime !== undefined) {
        body.endTime = patch.endTime.toISOString();
      }
      if (patch.isAllDay !== undefined) body.isAllDay = patch.isAllDay;
      if (patch.timezone !== undefined) body.timezone = patch.timezone;

      const response = await client.patch<{ success: boolean; data: CalendarEvent }>(
        `calendar-events/${id}`,
        body
      );
      return response.data;
    },
    onMutate: async (input) => {
      // Patch the event in EVERY cached event range so the change shows
      // up across all open views (board sidebar, calendar week, etc.),
      // not just the one that originated the mutation. Snapshots
      // restore each range on rollback.
      const eventsPrefix = ["calendars", "events"] as const;
      await queryClient.cancelQueries({ queryKey: eventsPrefix });
      const snapshots: Array<[unknown[], CalendarEvent[]]> = [];
      const cached = queryClient.getQueriesData<CalendarEvent[]>({
        queryKey: eventsPrefix,
      });
      // An event moved into a range that doesn't hold it yet (carried to
      // another day or week) is added there too, so it shows at once.
      let original: CalendarEvent | undefined;
      for (const [, data] of cached) {
        original = data?.find((ev) => ev.id === input.id);
        if (original) break;
      }
      const moved =
        original && input.patch.startTime && input.patch.endTime
          ? ({
              ...original,
              startTime: input.patch.startTime.toISOString(),
              endTime: input.patch.endTime.toISOString(),
            } as unknown as CalendarEvent)
          : undefined;
      for (const [key, data] of cached) {
        if (!data) continue;
        snapshots.push([key as unknown[], data]);
        const k = key as unknown[];
        // Placed by its new times; the rest of the patch is merged below.
        const list =
          moved && typeof k[2] === "string" && typeof k[3] === "string"
            ? placeMovedEvent(data, moved, k[2], k[3])
            : data;
        const next: CalendarEvent[] = list.map((ev) => {
          if (ev.id !== input.id) return ev;
          // Wire shape: API serialises Date → ISO string, so optimistic
          // values must be ISO strings to match the refetch payload.
          const merged: CalendarEvent = { ...ev };
          if (input.patch.title !== undefined) merged.title = input.patch.title;
          if (input.patch.description !== undefined) {
            merged.description = input.patch.description;
          }
          if (input.patch.location !== undefined) {
            merged.location = input.patch.location;
          }
          if (input.patch.startTime !== undefined) {
            (merged as unknown as { startTime: string }).startTime =
              input.patch.startTime.toISOString();
          }
          if (input.patch.endTime !== undefined) {
            (merged as unknown as { endTime: string }).endTime =
              input.patch.endTime.toISOString();
          }
          if (input.patch.isAllDay !== undefined) {
            merged.isAllDay = input.patch.isAllDay;
          }
          if (input.patch.timezone !== undefined) {
            merged.timezone = input.patch.timezone;
          }
          return merged;
        });
        queryClient.setQueryData<CalendarEvent[]>(key, next);
      }
      return { snapshots };
    },
    onError: (error, input, context) => {
      const isOutOfSync =
        isApiError(error) && error.code === "EVENT_OUT_OF_SYNC";
      if (context?.snapshots) {
        if (isOutOfSync) {
          // The server has already deleted the stale row — restoring
          // the snapshot would put the dead event back in the cache
          // for the brief window before the refetch lands, causing a
          // visible flash. Filter the event out of every cached range
          // instead, so it disappears immediately and stays gone.
          for (const [key, prior] of context.snapshots) {
            queryClient.setQueryData<CalendarEvent[]>(
              key,
              prior.filter((ev) => ev.id !== input.id)
            );
          }
        } else {
          // Real failure (validation, auth, network) — restore the
          // snapshot so the user's pre-mutation state is preserved.
          for (const [key, prior] of context.snapshots) {
            queryClient.setQueryData(key, prior);
          }
        }
      }
      const { title, description } = describeWriteBackError(error, "update");
      toast({ variant: "destructive", title, description });
      if (isOutOfSync) {
        queryClient.invalidateQueries({ queryKey: calendarKeys.all });
      }
    },
    onSettled: () => {
      // Invalidate ALL cached calendar-event ranges so other open
      // views (board sidebar showing day, main calendar showing week,
      // a stale month range from a prior render) all refetch the
      // canonical state. Without the broader invalidation, a saved
      // edit would only land in the range that originated the
      // mutation, leaving siblings stale or showing the event in the
      // wrong slot if its time changed enough to leave the range.
      queryClient.invalidateQueries({ queryKey: calendarKeys.all });
    },
  });
}

/**
 * Answer an invitation (going / maybe / not going). The answer shows at
 * once in every cached range and rolls back if the provider refuses.
 */
export function useRespondToCalendarEvent() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      response,
    }: {
      id: string;
      response: CalendarRsvpResponse;
    }): Promise<CalendarEvent> => {
      const client = getApiClient();
      const result = await client.post<{ success: boolean; data: CalendarEvent }>(
        `calendar-events/${id}/rsvp`,
        { response }
      );
      return result.data;
    },
    onMutate: async ({ id, response }) => {
      const eventsPrefix = ["calendars", "events"] as const;
      await queryClient.cancelQueries({ queryKey: eventsPrefix });
      const snapshots = queryClient.getQueriesData<CalendarEvent[]>({
        queryKey: eventsPrefix,
      });
      for (const [key, data] of snapshots) {
        if (!data) continue;
        queryClient.setQueryData<CalendarEvent[]>(
          key,
          data.map((ev) =>
            ev.id === id ? { ...ev, responseStatus: response } : ev
          )
        );
      }
      return { snapshots };
    },
    onError: (error, _input, context) => {
      for (const [key, prior] of context?.snapshots ?? []) {
        queryClient.setQueryData(key, prior);
      }
      toast({
        variant: "destructive",
        title: "응답을 보낼 수 없어요",
        description: isApiError(error) ? error.message : "다시 시도해 주세요.",
      });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: calendarKeys.all });
    },
  });
}

/**
 * Delete an external calendar event upstream + locally.
 */
export function useDeleteCalendarEvent() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
    }: {
      id: string;
      rangeFrom: string;
      rangeTo: string;
    }): Promise<void> => {
      const client = getApiClient();
      await client.delete(`calendar-events/${id}`);
    },
    onMutate: async (input) => {
      // Optimistically remove the event from EVERY cached event range
      // (the prefix `["calendars","events"]` matches all ranges) so it
      // disappears from all open views — board sidebar, calendar week,
      // any stale ranges — not just the one that originated the call.
      // Snapshot each range so rollback restores them all on error.
      const eventsPrefix = ["calendars", "events"] as const;
      await queryClient.cancelQueries({ queryKey: eventsPrefix });
      const snapshots: Array<[unknown[], CalendarEvent[]]> = [];
      const cached = queryClient.getQueriesData<CalendarEvent[]>({
        queryKey: eventsPrefix,
      });
      for (const [key, data] of cached) {
        if (!data) continue;
        snapshots.push([key as unknown[], data]);
        queryClient.setQueryData<CalendarEvent[]>(
          key,
          data.filter((ev) => ev.id !== input.id)
        );
      }
      return { snapshots };
    },
    onError: (error, _input, context) => {
      if (context?.snapshots) {
        for (const [key, prior] of context.snapshots) {
          queryClient.setQueryData(key, prior);
        }
      }
      const { title, description } = describeWriteBackError(error, "delete");
      toast({ variant: "destructive", title, description });
    },
    onSettled: () => {
      // Invalidate ALL cached ranges — same reasoning as update.
      queryClient.invalidateQueries({ queryKey: calendarKeys.all });
    },
  });
}

/**
 * Initiate OAuth flow for a calendar provider
 * Calls the API with auth to get the OAuth URL, then redirects.
 *
 * In the desktop app the provider's sign-in page opens in the system browser:
 * loading it inside the app's only window left no way back if the user
 * stopped halfway (#205). The callback saves the account server-side, so the
 * app just refetches calendars when its window regains focus.
 */
let focusQueryClient: QueryClient | undefined;
let stopRefetchOnFocusTimer: ReturnType<typeof setTimeout> | undefined;
function refetchCalendarsOnFocus() {
  void focusQueryClient?.invalidateQueries({ queryKey: calendarKeys.all });
}

export function useInitiateOAuth() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (provider: "google" | "outlook"): Promise<string> => {
      const client = getApiClient();
      const response = await client.get<{
        success: boolean;
        data: { authUrl: string; state: string };
      }>(`calendar/oauth/${provider}/initiate`);
      return response.data.authUrl;
    },
    onSuccess: async (authUrl) => {
      if (isDesktop()) {
        const { invoke } = await import("@tauri-apps/api/core");
        await invoke("plugin:shell|open", { path: authUrl });
        toast({
          title: "브라우저에서 연결을 마무리하세요",
          description: "접근을 승인하면 캘린더가 여기에 나타나요.",
        });
        focusQueryClient = queryClient;
        window.addEventListener("focus", refetchCalendarsOnFocus);
        clearTimeout(stopRefetchOnFocusTimer);
        stopRefetchOnFocusTimer = setTimeout(
          () => window.removeEventListener("focus", refetchCalendarsOnFocus),
          15 * 60 * 1000
        );
        return;
      }
      window.location.href = authUrl;
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        title: "캘린더를 연결하지 못했어요",
        description: error instanceof Error ? error.message : "알 수 없는 오류",
      });
    },
  });
}

// Re-export types for convenience
export type {
  CalendarAccount,
  Calendar,
  CalendarEvent,
  ConnectCalDavRequest,
  UpdateCalendarRequest,
};
