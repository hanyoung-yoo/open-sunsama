import { useChannels } from "@/hooks/useChannels";
import { useTaskCalendarPreference } from "./task-calendar-setting";
import {
  Loader2,
  RefreshCw,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Clock,
  MoreVertical,
  RotateCcw,
  Lock,
} from "lucide-react";
import {
  Button,
  Switch,
  Badge,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui";
import { CalendarColorPicker } from "./calendar-color-picker";
import { cn } from "@/lib/utils";
import type { CalendarAccount, Calendar } from "@/hooks/useCalendars";
import { PROVIDER_CONFIG } from "./calendar-provider-icons";

/**
 * Format a date string for display as "last synced" time
 */
function formatSyncTime(dateString: string | null): string {
  if (!dateString) return "없음";
  
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return "방금";
  if (diffMins < 60) return `${diffMins}분 전`;
  if (diffHours < 24) return `${diffHours}시간 전`;
  if (diffDays < 7) return `${diffDays}일 전`;
  
  return date.toLocaleDateString("ko-KR");
}

/**
 * Sync status badge component
 */
export function SyncStatusBadge({
  status,
  lastSyncedAt,
  syncError,
}: {
  status: CalendarAccount["syncStatus"];
  lastSyncedAt: string | null;
  syncError: string | null;
}) {
  if (status === "syncing") {
    return (
      <Badge variant="secondary" className="gap-1">
        <Loader2 className="h-3 w-3 animate-spin" />
        동기화 중
      </Badge>
    );
  }

  if (status === "error") {
    return (
      <Badge variant="destructive" className="gap-1" title={syncError || undefined}>
        <AlertCircle className="h-3 w-3" />
        오류
      </Badge>
    );
  }

  return (
    <Badge variant="outline" className="gap-1 text-muted-foreground">
      <Clock className="h-3 w-3" />
      {formatSyncTime(lastSyncedAt)}
    </Badge>
  );
}

/**
 * Individual calendar item with toggle
 */
export function CalendarItem({
  calendar,
  defaultForEvents,
  defaultForTasks,
  onToggleEnabled,
  onSetDefaultEvents,
  onSetDefaultTasks,
  onSetColor,
  onSetChannel,
  isUpdating,
}: {
  calendar: Calendar;
  defaultForEvents: boolean;
  defaultForTasks: boolean;
  onToggleEnabled: () => void;
  onSetDefaultEvents: () => void;
  onSetDefaultTasks: () => void;
  /**
   * Persist a custom color override for this calendar. Pass null to
   * clear the override (the per-calendar dot then falls back to
   * whatever the provider assigned at first sync).
   */
  onSetColor: (color: string | null) => void;
  /** Events from this calendar show under this channel (null clears). */
  onSetChannel: (channelId: string | null) => void;
  isUpdating: boolean;
}) {
  const { data: channels = [] } = useChannels();
  return (
    <div className="flex items-center justify-between gap-2 py-2">
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <Switch
          className="shrink-0"
          checked={calendar.isEnabled}
          onCheckedChange={onToggleEnabled}
          disabled={isUpdating}
        />
        <CalendarColorPicker
          value={calendar.color}
          disabled={isUpdating}
          onChange={(c) => onSetColor(c)}
          onClear={() => onSetColor(null)}
        />
        <span
          className={cn(
            "truncate text-sm",
            !calendar.isEnabled && "text-muted-foreground"
          )}
        >
          {calendar.name}
        </span>
        {calendar.isReadOnly && (
          <span
            title="읽기 전용 캘린더"
            className="inline-flex shrink-0 items-center text-muted-foreground/60"
          >
            <Lock className="h-3.5 w-3.5" aria-label="Read-only" />
          </span>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <select
          aria-label={`${calendar.name}의 기본 채널`}
          title="이 캘린더의 일정은 이 채널에 속해요"
          value={calendar.defaultChannelId ?? ""}
          disabled={isUpdating}
          onChange={(e) => onSetChannel(e.target.value || null)}
          className="h-7 max-w-[7rem] rounded-md border border-transparent bg-transparent px-1 text-xs text-muted-foreground hover:border-border focus:outline-hidden"
        >
          <option value="">채널 없음</option>
          {channels.map((c) => (
            <option key={c.id} value={c.id}>
              #{c.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={onSetDefaultEvents}
          disabled={
            isUpdating || !calendar.isEnabled || calendar.isReadOnly
          }
          className={cn(
            "flex h-7 items-center gap-1 rounded-md border px-2 text-xs transition-colors",
            defaultForEvents
              ? "border-primary bg-primary/10 text-primary"
              : "border-transparent text-muted-foreground hover:border-border hover:text-foreground",
            (!calendar.isEnabled || isUpdating || calendar.isReadOnly) &&
              "cursor-not-allowed opacity-50"
          )}
          title={
            calendar.isReadOnly
              ? "읽기 전용 캘린더는 새 일정의 기본값으로 쓸 수 없어요"
              : "HyCalendar에서 새 일정을 만들 때 기본으로 고를 캘린더"
          }
        >
          {defaultForEvents && <CheckCircle2 className="h-3 w-3" />}
          일정
        </button>
        <button
          type="button"
          onClick={onSetDefaultTasks}
          disabled={isUpdating || !calendar.isEnabled || calendar.isReadOnly}
          className={cn(
            "flex h-7 items-center gap-1 rounded-md border px-2 text-xs transition-colors",
            defaultForTasks
              ? "border-primary bg-primary/10 text-primary"
              : "border-transparent text-muted-foreground hover:border-border hover:text-foreground",
            (!calendar.isEnabled || isUpdating || calendar.isReadOnly) &&
              "cursor-not-allowed opacity-50"
          )}
          title={
            defaultForTasks
              ? "채널 연결이 없는 할 일의 타임블록을 이 캘린더에 써요 (다시 누르면 해제)"
              : "채널 연결이 없는 할 일의 타임블록을 이 캘린더에 쓰기"
          }
        >
          {defaultForTasks && <CheckCircle2 className="h-3 w-3" />}
          할 일
        </button>
      </div>
    </div>
  );
}

/**
 * Account card with calendars list
 */
export function AccountCard({
  account,
  calendars,
  onSync,
  onForceResync,
  onRemove,
  onUpdateCalendar,
  isSyncing,
  isUpdatingCalendar,
}: {
  account: CalendarAccount;
  calendars: Calendar[];
  onSync: () => void;
  /**
   * Wipes local events for this account's calendars and re-fetches
   * from scratch. Used as a self-service repair for past attribution
   * bugs where events landed under the wrong calendar.
   */
  onForceResync: () => void;
  onRemove: () => void;
  onUpdateCalendar: (
    calendarId: string,
    data: {
      isEnabled?: boolean;
      isDefaultForEvents?: boolean;
      isDefaultForTasks?: boolean;
      defaultChannelId?: string | null;
      color?: string | null;
    }
  ) => void;
  isSyncing: boolean;
  isUpdatingCalendar: boolean;
}) {
  const config = PROVIDER_CONFIG[account.provider];
  const Icon = config.icon;

  const handleSetDefaultEvents = (calendarId: string) => {
    // Clear other defaults first, then set this one
    calendars.forEach((cal) => {
      if (cal.isDefaultForEvents && cal.id !== calendarId) {
        onUpdateCalendar(cal.id, { isDefaultForEvents: false });
      }
    });
    onUpdateCalendar(calendarId, { isDefaultForEvents: true });
  };

  // "할 일" = the fallback calendar timeboxes are written to
  // (preferences.taskCalendarId, same as the dropdown under the accounts).
  // Pressing the selected one again turns calendar writes off.
  const { taskCalendarId, setTaskCalendarId } = useTaskCalendarPreference();
  const handleSetDefaultTasks = (calendarId: string) => {
    setTaskCalendarId(taskCalendarId === calendarId ? null : calendarId);
  };

  return (
    <div className="rounded-lg border bg-card">
      {/* Account header */}
      <div className="flex items-center justify-between border-b px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <Icon className="h-5 w-5 shrink-0" />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{account.email}</p>
            <p className="text-xs text-muted-foreground">{config.name}</p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <SyncStatusBadge
            status={account.syncStatus}
            lastSyncedAt={account.lastSyncedAt}
            syncError={account.syncError}
          />
          <Button
            variant="ghost"
            size="sm"
            onClick={onSync}
            disabled={isSyncing || account.syncStatus === "syncing"}
            title="지금 동기화"
          >
            <RefreshCw
              className={cn("h-4 w-4", isSyncing && "animate-spin")}
            />
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" title="더보기">
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                onClick={onForceResync}
                disabled={isSyncing || account.syncStatus === "syncing"}
              >
                <RotateCcw className="mr-2 h-4 w-4" />
                초기화 후 다시 동기화
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={onRemove}
                className="text-destructive focus:text-destructive"
              >
                <Trash2 className="mr-2 h-4 w-4" />
                계정 연결 해제
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Calendars list */}
      <div className="divide-y px-4">
        {calendars.length === 0 ? (
          // Only show "No calendars found" if account has been synced at least once
          account.syncStatus === "syncing" || isSyncing ? (
            <div className="flex items-center justify-center gap-2 py-4">
              <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
              <span className="text-sm text-muted-foreground">캘린더 동기화 중…</span>
            </div>
          ) : !account.lastSyncedAt ? (
            <p className="py-4 text-center text-sm text-muted-foreground">
              동기화를 눌러 캘린더를 불러오세요
            </p>
          ) : (
            <p className="py-4 text-center text-sm text-muted-foreground">
              캘린더가 없어요
            </p>
          )
        ) : (
          calendars.map((calendar) => (
            <CalendarItem
              key={calendar.id}
              calendar={calendar}
              defaultForEvents={calendar.isDefaultForEvents}
              defaultForTasks={taskCalendarId === calendar.id}
              onToggleEnabled={() =>
                onUpdateCalendar(calendar.id, { isEnabled: !calendar.isEnabled })
              }
              onSetDefaultEvents={() => handleSetDefaultEvents(calendar.id)}
              onSetDefaultTasks={() => handleSetDefaultTasks(calendar.id)}
              onSetColor={(color) => onUpdateCalendar(calendar.id, { color })}
              onSetChannel={(defaultChannelId) =>
                onUpdateCalendar(calendar.id, { defaultChannelId })
              }
              isUpdating={isUpdatingCalendar}
            />
          ))
        )}
      </div>
    </div>
  );
}
