import * as React from "react";
import { CalendarClock, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/** A task's due date: a button that opens a date input, with a clear action. */
export function DueDateField({
  value,
  onChange,
  className,
}: {
  value: string | null | undefined;
  onChange: (dueDate: string | null) => void;
  className?: string;
}) {
  const [open, setOpen] = React.useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className={className} aria-label={value ? `마감 ${value}` : "마감일 설정"}>
          <CalendarClock className="h-3.5 w-3.5" />
          <span>{value ?? "마감일"}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="flex w-auto items-center gap-2 p-2" align="start">
        <input
          type="date"
          value={value ?? ""}
          aria-label="마감일"
          onChange={(e) => {
            onChange(e.target.value || null);
            setOpen(false);
          }}
          className="h-8 rounded-md border bg-background px-2 text-sm"
        />
        {value && (
          <button
            type="button"
            aria-label="마감일 지우기"
            onClick={() => {
              onChange(null);
              setOpen(false);
            }}
            className="rounded p-1 text-muted-foreground hover:bg-accent"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </PopoverContent>
    </Popover>
  );
}
