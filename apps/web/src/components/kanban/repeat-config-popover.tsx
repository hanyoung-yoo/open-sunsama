import * as React from "react";
import { format } from "date-fns";
import { Repeat, Check, Clock, X } from "lucide-react";
import type {
  RecurrenceType,
  DayOfWeek,
  CreateTaskSeriesInput,
} from "@open-sunsama/types";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
  Button,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Input,
  Label,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui";
import { cn } from "@/lib/utils";
import { uses24HourClock } from "@/lib/time-format";

/**
 * Convert 24h time (HH:MM) to the user's clock style for display
 */
export function formatTimeOfDay(time24: string): string {
  if (!time24) return "";
  const [hours, minutes] = time24.split(":").map(Number);
  if (hours === undefined || minutes === undefined) return "";
  if (uses24HourClock()) {
    return `${hours.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}`;
  }
  const period = hours >= 12 ? "오후" : "오전";
  const hours12 = hours % 12 || 12;
  return `${period} ${hours12}:${minutes.toString().padStart(2, "0")}`;
}

/**
 * Parse flexible time input to 24h format (HH:MM)
 * Accepts: "9am", "9:30am", "9:30 AM", "14:00", "2pm", etc.
 */
function parseTimeInput(input: string): string | null {
  if (!input) return null;
  const cleaned = input.trim().toLowerCase();

  // Try parsing 24h format first (HH:MM)
  const match24 = cleaned.match(/^(\d{1,2}):(\d{2})$/);
  if (match24) {
    const h = parseInt(match24[1]!, 10);
    const m = parseInt(match24[2]!, 10);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}`;
    }
  }

  // Try parsing 12h format (with or without minutes)
  const match12 = cleaned.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/);
  if (match12) {
    let h = parseInt(match12[1]!, 10);
    const m = match12[2] ? parseInt(match12[2], 10) : 0;
    const period = match12[3];

    if (h >= 1 && h <= 12 && m >= 0 && m <= 59) {
      if (period === "pm" && h !== 12) h += 12;
      if (period === "am" && h === 12) h = 0;
      return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}`;
    }
  }

  return null;
}

/**
 * Optional time input with AM/PM support
 */
interface TimeInputProps {
  value: string; // 24h format or empty
  onChange: (value: string) => void;
  placeholder?: string;
}

function TimeInput({
  value,
  onChange,
  placeholder = uses24HourClock() ? "예: 09:00, 14:30" : "예: 9am, 2:30pm",
}: TimeInputProps) {
  const [inputValue, setInputValue] = React.useState(() =>
    value ? formatTimeOfDay(value) : ""
  );
  const [isEditing, setIsEditing] = React.useState(false);

  // Update input when external value changes
  React.useEffect(() => {
    if (!isEditing) {
      setInputValue(value ? formatTimeOfDay(value) : "");
    }
  }, [value, isEditing]);

  const handleBlur = () => {
    setIsEditing(false);
    if (!inputValue.trim()) {
      onChange("");
      return;
    }
    const parsed = parseTimeInput(inputValue);
    if (parsed) {
      onChange(parsed);
      setInputValue(formatTimeOfDay(parsed));
    } else {
      // Reset to previous valid value
      setInputValue(value ? formatTimeOfDay(value) : "");
    }
  };

  const handleClear = () => {
    onChange("");
    setInputValue("");
  };

  return (
    <div className="relative">
      <div className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
        <Clock className="h-4 w-4" />
      </div>
      <Input
        value={inputValue}
        onChange={(e) => {
          setIsEditing(true);
          setInputValue(e.target.value);
        }}
        onBlur={handleBlur}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            (e.target as HTMLInputElement).blur();
          }
        }}
        placeholder={placeholder}
        className="pl-9 pr-8"
      />
      {inputValue && (
        <button
          type="button"
          onClick={handleClear}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-1"
        >
          <X className="h-3 w-3" />
        </button>
      )}
    </div>
  );
}

/**
 * Recurrence type options with labels
 */
const RECURRENCE_TYPE_OPTIONS: { value: RecurrenceType; label: string }[] = [
  { value: "daily", label: "매일" },
  { value: "weekdays", label: "평일" },
  { value: "weekly", label: "매주" },
  { value: "monthly_date", label: "매월 특정 날짜..." },
  { value: "monthly_weekday", label: "매월 특정 요일..." },
  { value: "yearly", label: "매년" },
];

/**
 * Day of week options
 */
const DAY_OF_WEEK_OPTIONS: { value: DayOfWeek; label: string }[] = [
  { value: 0, label: "일요일" },
  { value: 1, label: "월요일" },
  { value: 2, label: "화요일" },
  { value: 3, label: "수요일" },
  { value: 4, label: "목요일" },
  { value: 5, label: "금요일" },
  { value: 6, label: "토요일" },
];

/**
 * Week frequency options
 */
const WEEK_FREQUENCY_OPTIONS = [
  { value: 1, label: "매주" },
  { value: 2, label: "격주" },
  { value: 3, label: "3주마다" },
  { value: 4, label: "4주마다" },
  { value: 6, label: "6주마다" },
];

/**
 * Month frequency options
 */
const MONTH_FREQUENCY_OPTIONS = [
  { value: 1, label: "매월" },
  { value: 2, label: "격월" },
  { value: 3, label: "3개월마다" },
  { value: 6, label: "6개월마다" },
];

/**
 * Week of month options for monthly_weekday
 */
const WEEK_OF_MONTH_OPTIONS = [
  { value: 1, label: "첫째" },
  { value: 2, label: "둘째" },
  { value: 3, label: "셋째" },
  { value: 4, label: "넷째" },
  { value: 5, label: "마지막" },
];

interface RepeatConfigPopoverProps {
  /**
   * Task title for display
   */
  title: string;
  /**
   * Optional initial configuration
   */
  initialConfig?: Partial<CreateTaskSeriesInput>;
  /**
   * Called when user saves the configuration
   */
  onSave: (config: CreateTaskSeriesInput) => void;
  /**
   * Optional trigger element (defaults to a button with repeat icon)
   */
  trigger?: React.ReactNode;
  /**
   * Whether the popover is open (controlled)
   */
  open?: boolean;
  /**
   * Called when open state changes
   */
  onOpenChange?: (open: boolean) => void;
}

export function RepeatConfigPopover({
  title,
  initialConfig,
  onSave,
  trigger,
  open,
  onOpenChange,
}: RepeatConfigPopoverProps) {
  // Form state
  const [recurrenceType, setRecurrenceType] = React.useState<RecurrenceType>(
    initialConfig?.recurrenceType ?? "weekly"
  );
  const [daysOfWeek, setDaysOfWeek] = React.useState<DayOfWeek[]>(
    initialConfig?.daysOfWeek ?? [new Date().getDay() as DayOfWeek]
  );
  const [frequency, setFrequency] = React.useState(
    initialConfig?.frequency ?? 1
  );
  const [startTime, setStartTime] = React.useState(
    initialConfig?.startTime ?? ""
  );
  const [dayOfMonth, setDayOfMonth] = React.useState(
    initialConfig?.dayOfMonth ?? new Date().getDate()
  );
  const [weekOfMonth, setWeekOfMonth] = React.useState(
    initialConfig?.weekOfMonth ?? 1
  );
  const [dayOfWeekMonthly, setDayOfWeekMonthly] = React.useState<DayOfWeek>(
    initialConfig?.dayOfWeekMonthly ?? (new Date().getDay() as DayOfWeek)
  );

  const handleDayToggle = (day: DayOfWeek) => {
    setDaysOfWeek((prev) => {
      if (prev.includes(day)) {
        // Don't allow removing the last day
        if (prev.length === 1) return prev;
        return prev.filter((d) => d !== day);
      }
      return [...prev, day].sort((a, b) => a - b);
    });
  };

  const handleSave = () => {
    const config: CreateTaskSeriesInput = {
      title,
      recurrenceType,
      frequency,
      startDate: format(new Date(), "yyyy-MM-dd"),
    };

    // Only include startTime if it's set
    if (startTime) {
      config.startTime = startTime;
    }

    // Add type-specific fields
    if (recurrenceType === "weekly") {
      config.daysOfWeek = daysOfWeek;
    } else if (recurrenceType === "monthly_date") {
      config.dayOfMonth = dayOfMonth;
    } else if (recurrenceType === "monthly_weekday") {
      config.weekOfMonth = weekOfMonth as 1 | 2 | 3 | 4 | 5;
      config.dayOfWeekMonthly = dayOfWeekMonthly;
    }

    onSave(config);
    onOpenChange?.(false);
  };

  // Get frequency options based on recurrence type
  const frequencyOptions =
    recurrenceType === "weekly"
      ? WEEK_FREQUENCY_OPTIONS
      : recurrenceType?.startsWith("monthly")
        ? MONTH_FREQUENCY_OPTIONS
        : WEEK_FREQUENCY_OPTIONS;

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        {trigger ?? (
          <Button variant="ghost" size="sm" className="gap-2">
            <Repeat className="h-4 w-4" />
            반복
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent className="w-80 p-4" align="start">
        <div className="space-y-4">
          {/* Recurrence Type */}
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground uppercase tracking-wider">
              반복 주기
            </Label>
            <Select
              value={recurrenceType}
              onValueChange={(v) => setRecurrenceType(v as RecurrenceType)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {RECURRENCE_TYPE_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Weekly: Day Selection */}
          {recurrenceType === "weekly" && (
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground uppercase tracking-wider">
                요일
              </Label>
              <div className="space-y-1">
                {DAY_OF_WEEK_OPTIONS.map((day) => (
                  <button
                    key={day.value}
                    type="button"
                    onClick={() => handleDayToggle(day.value)}
                    className={cn(
                      "flex w-full items-center justify-between rounded-md px-3 py-2 text-sm",
                      "hover:bg-accent transition-colors",
                      daysOfWeek.includes(day.value) && "bg-accent"
                    )}
                  >
                    <span>{day.label}</span>
                    {daysOfWeek.includes(day.value) && (
                      <Check className="h-4 w-4 text-primary" />
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Monthly by Date */}
          {recurrenceType === "monthly_date" && (
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground uppercase tracking-wider">
                날짜
              </Label>
              <Input
                type="number"
                min={1}
                max={31}
                value={dayOfMonth}
                onChange={(e) => setDayOfMonth(parseInt(e.target.value) || 1)}
              />
            </div>
          )}

          {/* Monthly by Weekday */}
          {recurrenceType === "monthly_weekday" && (
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground uppercase tracking-wider">
                요일
              </Label>
              <div className="flex gap-2">
                <Select
                  value={String(weekOfMonth)}
                  onValueChange={(v) =>
                    setWeekOfMonth(parseInt(v) as 1 | 2 | 3 | 4 | 5)
                  }
                >
                  <SelectTrigger className="w-28">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {WEEK_OF_MONTH_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={String(opt.value)}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select
                  value={String(dayOfWeekMonthly)}
                  onValueChange={(v) =>
                    setDayOfWeekMonthly(parseInt(v) as DayOfWeek)
                  }
                >
                  <SelectTrigger className="flex-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DAY_OF_WEEK_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={String(opt.value)}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          {/* Frequency (only for weekly/monthly) */}
          {(recurrenceType === "weekly" ||
            recurrenceType?.startsWith("monthly")) && (
            <div className="space-y-2">
              <Select
                value={String(frequency)}
                onValueChange={(v) => setFrequency(parseInt(v))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {frequencyOptions.map((opt) => (
                    <SelectItem key={opt.value} value={String(opt.value)}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Start Time (optional) */}
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground uppercase tracking-wider">
              대략적인 시간 (선택)
            </Label>
            <TimeInput value={startTime} onChange={setStartTime} />
          </div>

          {/* Save Button */}
          <Button onClick={handleSave} className="w-full">
            저장
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

/**
 * Shared form content for repeat configuration
 */
interface RepeatConfigFormProps {
  title: string;
  initialConfig?: Partial<CreateTaskSeriesInput>;
  onSave: (config: CreateTaskSeriesInput) => void;
  onCancel?: () => void;
}

function RepeatConfigForm({
  title,
  initialConfig,
  onSave,
  onCancel,
}: RepeatConfigFormProps) {
  // Form state
  const [recurrenceType, setRecurrenceType] = React.useState<RecurrenceType>(
    initialConfig?.recurrenceType ?? "weekly"
  );
  const [daysOfWeek, setDaysOfWeek] = React.useState<DayOfWeek[]>(
    initialConfig?.daysOfWeek ?? [new Date().getDay() as DayOfWeek]
  );
  const [frequency, setFrequency] = React.useState(
    initialConfig?.frequency ?? 1
  );
  const [startTime, setStartTime] = React.useState(
    initialConfig?.startTime ?? ""
  );
  const [dayOfMonth, setDayOfMonth] = React.useState(
    initialConfig?.dayOfMonth ?? new Date().getDate()
  );
  const [weekOfMonth, setWeekOfMonth] = React.useState(
    initialConfig?.weekOfMonth ?? 1
  );
  const [dayOfWeekMonthly, setDayOfWeekMonthly] = React.useState<DayOfWeek>(
    initialConfig?.dayOfWeekMonthly ?? (new Date().getDay() as DayOfWeek)
  );

  const handleDayToggle = (day: DayOfWeek) => {
    setDaysOfWeek((prev) => {
      if (prev.includes(day)) {
        if (prev.length === 1) return prev;
        return prev.filter((d) => d !== day);
      }
      return [...prev, day].sort((a, b) => a - b);
    });
  };

  const handleSave = () => {
    const config: CreateTaskSeriesInput = {
      title,
      recurrenceType,
      frequency,
      startDate: format(new Date(), "yyyy-MM-dd"),
    };

    // Only include startTime if it's set
    if (startTime) {
      config.startTime = startTime;
    }

    if (recurrenceType === "weekly") {
      config.daysOfWeek = daysOfWeek;
    } else if (recurrenceType === "monthly_date") {
      config.dayOfMonth = dayOfMonth;
    } else if (recurrenceType === "monthly_weekday") {
      config.weekOfMonth = weekOfMonth as 1 | 2 | 3 | 4 | 5;
      config.dayOfWeekMonthly = dayOfWeekMonthly;
    }

    onSave(config);
  };

  const frequencyOptions =
    recurrenceType === "weekly"
      ? WEEK_FREQUENCY_OPTIONS
      : recurrenceType?.startsWith("monthly")
        ? MONTH_FREQUENCY_OPTIONS
        : WEEK_FREQUENCY_OPTIONS;

  return (
    <div className="space-y-4">
      {/* Recurrence Type */}
      <div className="space-y-2">
        <Label className="text-xs text-muted-foreground uppercase tracking-wider">
          반복 주기
        </Label>
        <Select
          value={recurrenceType}
          onValueChange={(v) => setRecurrenceType(v as RecurrenceType)}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {RECURRENCE_TYPE_OPTIONS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Weekly: Day Selection */}
      {recurrenceType === "weekly" && (
        <div className="space-y-2">
          <Label className="text-xs text-muted-foreground uppercase tracking-wider">
            요일
          </Label>
          <div className="space-y-1">
            {DAY_OF_WEEK_OPTIONS.map((day) => (
              <button
                key={day.value}
                type="button"
                onClick={() => handleDayToggle(day.value)}
                className={cn(
                  "flex w-full items-center justify-between rounded-md px-3 py-2 text-sm",
                  "hover:bg-accent transition-colors",
                  daysOfWeek.includes(day.value) && "bg-accent"
                )}
              >
                <span>{day.label}</span>
                {daysOfWeek.includes(day.value) && (
                  <Check className="h-4 w-4 text-primary" />
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Monthly by Date */}
      {recurrenceType === "monthly_date" && (
        <div className="space-y-2">
          <Label className="text-xs text-muted-foreground uppercase tracking-wider">
            날짜
          </Label>
          <Input
            type="number"
            min={1}
            max={31}
            value={dayOfMonth}
            onChange={(e) => setDayOfMonth(parseInt(e.target.value) || 1)}
          />
        </div>
      )}

      {/* Monthly by Weekday */}
      {recurrenceType === "monthly_weekday" && (
        <div className="space-y-2">
          <Label className="text-xs text-muted-foreground uppercase tracking-wider">
            요일
          </Label>
          <div className="flex gap-2">
            <Select
              value={String(weekOfMonth)}
              onValueChange={(v) =>
                setWeekOfMonth(parseInt(v) as 1 | 2 | 3 | 4 | 5)
              }
            >
              <SelectTrigger className="w-28">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {WEEK_OF_MONTH_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={String(opt.value)}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={String(dayOfWeekMonthly)}
              onValueChange={(v) =>
                setDayOfWeekMonthly(parseInt(v) as DayOfWeek)
              }
            >
              <SelectTrigger className="flex-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DAY_OF_WEEK_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={String(opt.value)}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      )}

      {/* Frequency (only for weekly/monthly) */}
      {(recurrenceType === "weekly" ||
        recurrenceType?.startsWith("monthly")) && (
        <div className="space-y-2">
          <Select
            value={String(frequency)}
            onValueChange={(v) => setFrequency(parseInt(v))}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {frequencyOptions.map((opt) => (
                <SelectItem key={opt.value} value={String(opt.value)}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {/* Start Time (optional) */}
      <div className="space-y-2">
        <Label className="text-xs text-muted-foreground uppercase tracking-wider">
          대략적인 시간 (선택)
        </Label>
        <TimeInput value={startTime} onChange={setStartTime} />
      </div>

      {/* Buttons */}
      <div className="flex gap-2">
        {onCancel && (
          <Button variant="outline" onClick={onCancel} className="flex-1">
            취소
          </Button>
        )}
        <Button onClick={handleSave} className={onCancel ? "flex-1" : "w-full"}>
          저장
        </Button>
      </div>
    </div>
  );
}

/**
 * Dialog version of repeat config - use this in context menus
 */
interface RepeatConfigDialogProps {
  title: string;
  initialConfig?: Partial<CreateTaskSeriesInput>;
  onSave: (config: CreateTaskSeriesInput) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function RepeatConfigDialog({
  title,
  initialConfig,
  onSave,
  open,
  onOpenChange,
}: RepeatConfigDialogProps) {
  const handleSave = (config: CreateTaskSeriesInput) => {
    onSave(config);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Repeat className="h-5 w-5" />
            반복 설정
          </DialogTitle>
        </DialogHeader>
        <RepeatConfigForm
          title={title}
          initialConfig={initialConfig}
          onSave={handleSave}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

/**
 * Format days of week for display
 */
export function formatDaysOfWeek(days: DayOfWeek[]): string {
  if (!days || days.length === 0) return "";
  if (days.length === 7) return "매일";
  if (
    days.length === 5 &&
    [1, 2, 3, 4, 5].every((d) => days.includes(d as DayOfWeek))
  ) {
    return "평일";
  }
  const dayNames = ["일", "월", "화", "수", "목", "금", "토"];
  return days.map((d) => dayNames[d]).join(", ");
}

/**
 * Get a human-readable schedule description
 */
export function getScheduleDescription(config: {
  recurrenceType: RecurrenceType;
  frequency: number;
  daysOfWeek?: DayOfWeek[];
  dayOfMonth?: number;
  weekOfMonth?: number;
  dayOfWeekMonthly?: DayOfWeek;
}): string {
  const {
    recurrenceType,
    frequency,
    daysOfWeek,
    dayOfMonth,
    weekOfMonth,
    dayOfWeekMonthly,
  } = config;
  const weekNames = ["", "첫째", "둘째", "셋째", "넷째", "마지막"];
  const dayNames = ["일요일", "월요일", "화요일", "수요일", "목요일", "금요일", "토요일"];
  const every = (unit: "일" | "주" | "개월" | "년", base: string, alt: string) =>
    frequency === 1 ? base : frequency === 2 && alt ? alt : `${frequency}${unit}마다`;

  let desc = "";
  switch (recurrenceType) {
    case "daily":
      desc = every("일", "매일", "");
      break;
    case "weekdays":
      desc = "평일마다";
      break;
    case "weekly": {
      const prefix = every("주", "매주", "격주");
      desc =
        daysOfWeek && daysOfWeek.length > 0
          ? `${prefix} ${formatDaysOfWeek(daysOfWeek)}`
          : prefix;
      break;
    }
    case "monthly_date":
      desc = `${every("개월", "매월", "격월")} ${dayOfMonth}일`;
      break;
    case "monthly_weekday":
      if (weekOfMonth && dayOfWeekMonthly !== undefined) {
        desc = `${every("개월", "매월", "격월")} ${weekNames[weekOfMonth]} ${dayNames[dayOfWeekMonthly]}`;
      }
      break;
    case "yearly":
      desc = every("년", "매년", "");
      break;
  }

  return desc;
}
