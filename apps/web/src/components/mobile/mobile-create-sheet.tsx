import * as React from "react";
import { Check, Loader2, X } from "lucide-react";
import { endOfDay, startOfDay } from "date-fns";
import { Dialog, DialogTitle, Input, Switch, TimeInput } from "@/components/ui";
import { BottomSheetContent } from "@/components/ui/bottom-sheet";
import {
  useCalendarAccounts,
  useCalendars,
  useCreateCalendarEvent,
} from "@/hooks/useCalendars";
import { useChannels } from "@/hooks/useChannels";
import { useCreateTask } from "@/hooks";
import { useCreateTimeBlock } from "@/hooks/useTimeBlocks";
import { toast } from "@/hooks/use-toast";
import { isCalendarReadOnlyForUi } from "@/lib/calendar-providers";
import {
  REPEAT_OPTIONS,
  allDayEventTimes,
  defaultChannelId,
  formRange,
  initialFormTimes,
  repeatRule,
  shiftEndWithStart,
  taskCreatePlan,
  type CreateFormTimes,
  type CreateKind,
  type RepeatOption,
} from "@/lib/create-sheet";
import { cn } from "@/lib/utils";

const LOCAL_CALENDAR = "local";

interface MobileCreateSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Prefilled range: the dragged block, or the + button's default hour. */
  start: Date;
  end: Date;
}

/**
 * Apple-Calendar-style "new" sheet for the phone: X, [이벤트 | 할 일], ✓ on
 * top; title; start/end with 하루 종일; 반복 and 위치 for an event; the
 * calendar (이벤트) or channel (할 일) to put it in.
 *
 * - 이벤트 creates a calendar event like the desktop EventForm (or a plain
 *   HyCalendar block when "HyCalendar" is picked).
 * - 할 일 creates a task on the start day and a confirmed time block at
 *   exactly that time, as dropping a task from the drawer does; the block
 *   mirrors to Google by the usual path. 하루 종일 makes just the task.
 */
export function MobileCreateSheet({ open, onOpenChange, start, end }: MobileCreateSheetProps) {
  const { data: calendars = [] } = useCalendars();
  const { data: accounts = [] } = useCalendarAccounts();
  const { data: channels = [] } = useChannels();
  const createEvent = useCreateCalendarEvent();
  const createBlock = useCreateTimeBlock();
  const createTask = useCreateTask();
  const [saving, setSaving] = React.useState(false);

  const [kind, setKind] = React.useState<CreateKind>("event");
  const [title, setTitle] = React.useState("");
  const [location, setLocation] = React.useState("");
  const [times, setTimes] = React.useState<CreateFormTimes>(() => initialFormTimes(start, end));
  const [repeat, setRepeat] = React.useState<RepeatOption>("none");
  const [calendarId, setCalendarId] = React.useState<string>("");
  const [channelId, setChannelId] = React.useState<string>("");

  const providerByAccount = React.useMemo(
    () => new Map(accounts.map((a) => [a.id, a.provider])),
    [accounts]
  );
  // Same list and order as the desktop EventForm.
  const writableCalendars = React.useMemo(() => {
    const isPrimary = (calendar: (typeof calendars)[number]) => {
      const account = accounts.find((a) => a.id === calendar.accountId);
      return (
        account?.provider === "google" &&
        !!account.email &&
        calendar.externalId?.toLowerCase() === account.email.toLowerCase()
      );
    };
    return calendars
      .filter(
        (c) => !isCalendarReadOnlyForUi(providerByAccount.get(c.accountId), c.isReadOnly) && c.isEnabled
      )
      .sort((a, b) => {
        if (a.isDefaultForEvents !== b.isDefaultForEvents) return a.isDefaultForEvents ? -1 : 1;
        if (isPrimary(a) !== isPrimary(b)) return isPrimary(a) ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
  }, [calendars, accounts, providerByAccount]);
  const openChannels = React.useMemo(
    () => channels.filter((c) => !c.archived).sort((a, b) => a.position - b.position),
    [channels]
  );

  // Fresh form each time it opens, prefilled from the range.
  React.useEffect(() => {
    if (!open) return;
    setKind("event");
    setTitle("");
    setLocation("");
    setRepeat("none");
    setTimes(initialFormTimes(start, end));
    setSaving(false);
  }, [open, start, end]);

  // Defaults once the lists are in: the first writable calendar, 일반.
  React.useEffect(() => {
    if (!open) return;
    setCalendarId((current) =>
      current && (current === LOCAL_CALENDAR || writableCalendars.some((c) => c.id === current))
        ? current
        : (writableCalendars[0]?.id ?? LOCAL_CALENDAR)
    );
  }, [open, writableCalendars]);
  React.useEffect(() => {
    if (!open) return;
    setChannelId((current) =>
      current && openChannels.some((c) => c.id === current)
        ? current
        : (defaultChannelId(openChannels) ?? "")
    );
  }, [open, openChannels]);

  const isLocal = calendarId === LOCAL_CALENDAR;
  const calendarProvider = isLocal
    ? undefined
    : providerByAccount.get(calendars.find((c) => c.id === calendarId)?.accountId ?? "");
  // The API repeats events on Google calendars only.
  const canRepeat = kind === "event" && calendarProvider === "google";
  const canAllDay = !(kind === "event" && isLocal);

  const setStart = (date: string, time: string) =>
    setTimes((prev) => ({ ...prev, startDate: date, startTime: time, ...shiftEndWithStart(prev, date, time) }));

  const close = () => onOpenChange(false);

  const save = async () => {
    const trimmed = title.trim();
    if (!trimmed || saving) return;
    const range = formRange({ ...times, allDay: canAllDay && times.allDay });
    if (!range.ok) {
      toast({ variant: "destructive", title: range.error });
      return;
    }
    const allDay = canAllDay && times.allDay;
    setSaving(true);
    try {
      if (kind === "task") {
        const plan = taskCreatePlan({
          title: trimmed,
          start: range.start,
          end: range.end,
          allDay,
          channelId: channelId || null,
        });
        const task = await createTask.mutateAsync(plan.task);
        if (plan.block) {
          // A block placed by hand is a confirmed one (it mirrors to Google).
          await createBlock.mutateAsync({
            taskId: task.id,
            title: task.title,
            startTime: plan.block.startTime,
            endTime: plan.block.endTime,
          });
        } else {
          toast({ title: "할 일을 만들었어요" });
        }
      } else if (isLocal) {
        await createBlock.mutateAsync({
          title: trimmed,
          startTime: range.start,
          endTime: range.end,
        });
      } else {
        const eventTimes = allDay ? allDayEventTimes(range.start, range.end) : range;
        await createEvent.mutateAsync({
          calendarId,
          rangeFrom: startOfDay(range.start).toISOString(),
          rangeTo: endOfDay(range.end).toISOString(),
          payload: {
            title: trimmed,
            location: location.trim() || null,
            startTime: eventTimes.start,
            endTime: eventTimes.end,
            isAllDay: allDay,
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            recurrenceRule: canRepeat ? repeatRule(repeat) : null,
          },
        });
        toast({ title: canRepeat && repeat !== "none" ? "반복 일정을 만들었어요" : "일정을 만들었어요" });
      }
      close();
    } catch {
      // The mutation hooks showed the error.
      setSaving(false);
    }
  };

  const rowClass = "flex min-h-11 items-center gap-2 px-3";
  const labelClass = "shrink-0 whitespace-nowrap text-[15px]";
  const selectClass =
    "h-9 min-w-0 max-w-[60%] rounded-md bg-transparent text-right text-[15px] text-muted-foreground outline-hidden focus-visible:ring-1 focus-visible:ring-primary/50";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <BottomSheetContent onDismiss={close} aria-describedby={undefined} data-create-sheet>
        <DialogTitle className="sr-only">새로 만들기</DialogTitle>
        <div className="flex shrink-0 items-center gap-3 px-4 pb-3">
          <button
            type="button"
            onClick={close}
            aria-label="닫기"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-muted text-foreground active:bg-muted/70"
          >
            <X className="h-5 w-5" />
          </button>
          <div
            role="radiogroup"
            aria-label="종류"
            className="mx-auto flex h-9 w-full max-w-[220px] items-center rounded-lg bg-muted p-0.5"
          >
            {(
              [
                { value: "event", label: "이벤트" },
                { value: "task", label: "할 일" },
              ] as const
            ).map((option) => (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={kind === option.value}
                onClick={() => setKind(option.value)}
                className={cn(
                  "h-8 flex-1 whitespace-nowrap rounded-md text-sm font-medium transition-colors",
                  kind === option.value
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground"
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void save()}
            disabled={!title.trim() || saving}
            aria-label="저장"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground active:bg-primary/85 disabled:opacity-40"
          >
            {saving ? <Loader2 className="h-5 w-5 animate-spin" /> : <Check className="h-5 w-5" />}
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 pb-6">
          <div className="divide-y divide-border/60 overflow-hidden rounded-xl bg-muted/50">
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) void save();
              }}
              placeholder="제목"
              aria-label="제목"
              autoFocus
              enterKeyHint="done"
              className="h-12 rounded-none border-0 bg-transparent px-3 text-base shadow-none focus-visible:ring-0"
            />
            {kind === "event" && (
              <Input
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="위치"
                aria-label="위치"
                disabled={isLocal}
                className="h-12 rounded-none border-0 bg-transparent px-3 text-base shadow-none focus-visible:ring-0"
              />
            )}
          </div>

          <div className="divide-y divide-border/60 overflow-hidden rounded-xl bg-muted/50">
            {canAllDay && (
              <label className={cn(rowClass, "justify-between")}>
                <span className={labelClass}>하루 종일</span>
                <Switch
                  checked={times.allDay}
                  onCheckedChange={(allDay) => setTimes((prev) => ({ ...prev, allDay }))}
                  aria-label="하루 종일"
                />
              </label>
            )}
            <div className={rowClass}>
              <span className={labelClass}>시작</span>
              <div className="ml-auto flex items-center gap-1.5">
                <input
                  type="date"
                  value={times.startDate}
                  onChange={(e) => e.target.value && setStart(e.target.value, times.startTime)}
                  aria-label="시작 날짜"
                  className="h-9 rounded-md bg-background px-2 text-[15px] tabular-nums"
                />
                {!(canAllDay && times.allDay) && (
                  <TimeInput
                    value={times.startTime}
                    onChange={(time) => setStart(times.startDate, time)}
                    aria-label="시작 시간"
                    className="w-[104px]"
                  />
                )}
              </div>
            </div>
            <div className={rowClass}>
              <span className={labelClass}>종료</span>
              <div className="ml-auto flex items-center gap-1.5">
                <input
                  type="date"
                  value={times.endDate}
                  onChange={(e) =>
                    e.target.value && setTimes((prev) => ({ ...prev, endDate: e.target.value }))
                  }
                  aria-label="종료 날짜"
                  className="h-9 rounded-md bg-background px-2 text-[15px] tabular-nums"
                />
                {!(canAllDay && times.allDay) && (
                  <TimeInput
                    value={times.endTime}
                    onChange={(time) => setTimes((prev) => ({ ...prev, endTime: time }))}
                    aria-label="종료 시간"
                    className="w-[104px]"
                  />
                )}
              </div>
            </div>
          </div>

          {kind === "event" && (
            <div className="overflow-hidden rounded-xl bg-muted/50">
              <label className={cn(rowClass, "justify-between")}>
                <span className={labelClass}>반복</span>
                <select
                  value={canRepeat ? repeat : "none"}
                  onChange={(e) => setRepeat(e.target.value as RepeatOption)}
                  disabled={!canRepeat}
                  aria-label="반복"
                  className={selectClass}
                >
                  {REPEAT_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              {!canRepeat && (
                <p className="px-3 pb-2 text-xs text-muted-foreground">
                  반복은 Google 캘린더 일정에서만 쓸 수 있어요
                </p>
              )}
            </div>
          )}

          <div className="overflow-hidden rounded-xl bg-muted/50">
            {kind === "event" ? (
              <label className={cn(rowClass, "justify-between")}>
                <span className={labelClass}>캘린더</span>
                <select
                  value={calendarId}
                  onChange={(e) => setCalendarId(e.target.value)}
                  aria-label="캘린더"
                  className={selectClass}
                >
                  {writableCalendars.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                  <option value={LOCAL_CALENDAR}>HyCalendar (블록만)</option>
                </select>
              </label>
            ) : (
              <label className={cn(rowClass, "justify-between")}>
                <span className={labelClass}>채널</span>
                <select
                  value={channelId}
                  onChange={(e) => setChannelId(e.target.value)}
                  aria-label="채널"
                  className={selectClass}
                >
                  {openChannels.length === 0 && <option value="">채널 없음</option>}
                  {openChannels.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          {kind === "task" && (
            <p className="px-1 text-xs text-muted-foreground">
              {canAllDay && times.allDay
                ? "그날의 할 일로 만들어요"
                : "할 일을 만들고 이 시간에 확정 블록으로 배치해요"}
            </p>
          )}
        </div>
      </BottomSheetContent>
    </Dialog>
  );
}
