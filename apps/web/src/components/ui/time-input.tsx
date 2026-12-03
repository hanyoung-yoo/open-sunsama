import * as React from "react";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { cn } from "@/lib/utils";
import {
  clockOptions,
  formatClockValue,
  nearestOptionIndex,
  parseClockInput,
} from "@/lib/clock-input";

interface TimeInputProps {
  /** "HH:mm" (24-hour), like a native time input. */
  value: string;
  /** Called once per committed change (Enter, blur or picking an option). */
  onChange: (value: string) => void;
  /** Minutes between options in the dropdown. */
  step?: number;
  className?: string;
  disabled?: boolean;
  "aria-label"?: string;
}

/**
 * Time field you can type into freely ("1830", "6:30", "오후 6시 반") or pick
 * from a 15-minute list. Replaces <input type="time">, whose segment typing
 * breaks when each keystroke is saved and the field re-renders.
 */
export function TimeInput({
  value,
  onChange,
  step = 15,
  className,
  disabled = false,
  "aria-label": ariaLabel,
}: TimeInputProps) {
  const options = React.useMemo(() => clockOptions(step), [step]);
  const [open, setOpen] = React.useState(false);
  const [draft, setDraft] = React.useState<string | null>(null);
  const [active, setActive] = React.useState(-1);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const listRef = React.useRef<HTMLDivElement>(null);
  const listId = React.useId();

  const display = draft ?? formatClockValue(value);

  const openList = () => {
    if (disabled) return;
    setActive(nearestOptionIndex(options, value));
    setOpen(true);
  };

  // Keep the highlighted option in view (centered when the list opens).
  const justOpened = React.useRef(false);
  React.useEffect(() => {
    if (open) justOpened.current = true;
  }, [open]);
  React.useEffect(() => {
    if (!open || active < 0) return;
    const frame = requestAnimationFrame(() => {
      const el = listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`);
      el?.scrollIntoView({ block: justOpened.current ? "center" : "nearest" });
      justOpened.current = false;
    });
    return () => cancelAnimationFrame(frame);
  }, [open, active]);

  const commit = (next: string | null) => {
    setDraft(null);
    setOpen(false);
    if (next && next !== value) onChange(next);
  };

  const commitDraft = () => {
    if (draft === null) {
      setOpen(false);
      return;
    }
    commit(parseClockInput(draft, value));
  };

  const move = (delta: number) => {
    if (!open) {
      openList();
      return;
    }
    const base = active < 0 ? nearestOptionIndex(options, value) : active;
    const next = (base + delta + options.length) % options.length;
    setActive(next);
    setDraft(formatClockValue(options[next]!));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // Typing in the field must not trigger page-level shortcuts.
    e.stopPropagation();
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        move(1);
        break;
      case "ArrowUp":
        e.preventDefault();
        move(-1);
        break;
      case "Enter":
        e.preventDefault();
        commitDraft();
        requestAnimationFrame(() => inputRef.current?.select());
        break;
      case "Escape":
        if (open || draft !== null) {
          e.preventDefault();
          setDraft(null);
          setOpen(false);
        }
        break;
    }
  };

  return (
    <PopoverPrimitive.Root open={open && !disabled} onOpenChange={(o) => !o && setOpen(false)}>
      <PopoverPrimitive.Anchor asChild>
        <input
          ref={inputRef}
          type="text"
          inputMode="text"
          autoComplete="off"
          spellCheck={false}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-label={ariaLabel}
          disabled={disabled}
          value={display}
          placeholder="--:--"
          onFocus={(e) => {
            openList();
            const target = e.currentTarget;
            requestAnimationFrame(() => target.select());
          }}
          onClick={() => !open && openList()}
          onChange={(e) => {
            const text = e.target.value;
            setDraft(text);
            if (!open) setOpen(true);
            const parsed = parseClockInput(text, value);
            if (parsed) setActive(nearestOptionIndex(options, parsed));
          }}
          onBlur={commitDraft}
          onKeyDown={handleKeyDown}
          className={cn(
            "flex h-8 w-full rounded-md border border-border/60 bg-background px-2.5 py-1.5 text-[13px] tabular-nums",
            "placeholder:text-muted-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary/50",
            "disabled:cursor-not-allowed disabled:opacity-50",
            className
          )}
        />
      </PopoverPrimitive.Anchor>
      {/* Not portaled: inside a Dialog/Sheet a portaled list can't scroll (scroll lock). */}
      <PopoverPrimitive.Content
        align="start"
        sideOffset={4}
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
        onInteractOutside={(e) => {
          if (inputRef.current?.contains(e.target as Node)) e.preventDefault();
        }}
        onEscapeKeyDown={(e) => e.stopPropagation()}
        onWheel={(e) => e.stopPropagation()}
        onTouchMove={(e) => e.stopPropagation()}
        className="z-50 min-w-[var(--radix-popper-anchor-width)] rounded-lg border border-border/60 bg-popover p-1 text-popover-foreground shadow-[0_8px_24px_-6px_rgb(0_0_0/0.35)] outline-hidden"
      >
        <div
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label={ariaLabel}
          className="max-h-60 overflow-y-auto overscroll-contain"
          // Keep focus in the input so typing continues and blur doesn't fire first.
          onMouseDown={(e) => e.preventDefault()}
        >
          {options.map((opt, i) => (
            <div
              key={opt}
              role="option"
              aria-selected={opt === value}
              data-index={i}
              onMouseEnter={() => setActive(i)}
              onClick={() => commit(opt)}
              className={cn(
                "cursor-pointer select-none whitespace-nowrap rounded-md px-2 py-1.5 text-sm tabular-nums",
                i === active && "bg-accent text-accent-foreground",
                opt === value && "font-semibold text-primary"
              )}
            >
              {formatClockValue(opt)}
            </div>
          ))}
        </div>
      </PopoverPrimitive.Content>
    </PopoverPrimitive.Root>
  );
}
