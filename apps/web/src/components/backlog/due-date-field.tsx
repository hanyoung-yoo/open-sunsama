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
        <button type="button" className={className} aria-label={value ? `Due ${value}` : "Set due date"}>
          <CalendarClock className="h-3.5 w-3.5" />
          <span>{value ?? "Due date"}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="flex w-auto items-center gap-2 p-2" align="start">
        <input
          type="date"
          value={value ?? ""}
          aria-label="Due date"
          onChange={(e) => {
            onChange(e.target.value || null);
            setOpen(false);
          }}
          className="h-8 rounded-md border bg-background px-2 text-sm"
        />
        {value && (
          <button
            type="button"
            aria-label="Clear due date"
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
