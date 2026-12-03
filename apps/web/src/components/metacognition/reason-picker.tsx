import * as React from "react";
import { Plus } from "lucide-react";
import { normalizeChips } from "@open-sunsama/utils/metacognition";
import { cn } from "@/lib/utils";
import { useReasonChips } from "@/hooks/useMetacognition";

/**
 * Reason chips: one tap picks a chip and submits it. "직접 입력" opens a
 * field for a chip of your own; Enter submits it (and it is remembered).
 */
export function ReasonPicker({
  onPick,
  disabled,
  selected,
  size = "md",
}: {
  onPick: (chip: string) => void;
  disabled?: boolean;
  /** Highlights a chip already picked (e.g. in the retro list). */
  selected?: string | null;
  size?: "sm" | "md";
}) {
  const chips = useReasonChips();
  const [custom, setCustom] = React.useState<string | null>(null);

  const submitCustom = () => {
    const [chip] = normalizeChips([custom ?? ""]);
    if (chip) onPick(chip);
    setCustom(null);
  };

  const chipClass = cn(
    "rounded-full border border-border bg-surface text-foreground transition-colors hover:bg-accent disabled:opacity-50",
    size === "sm" ? "h-6 px-2 text-[11px]" : "h-7 px-2.5 text-xs"
  );

  return (
    <div className="flex flex-wrap gap-1.5" data-testid="reason-picker">
      {chips.map((chip) => (
        <button
          key={chip}
          type="button"
          disabled={disabled}
          className={cn(chipClass, selected === chip && "border-primary bg-primary/10 text-primary")}
          onClick={() => onPick(chip)}
        >
          #{chip}
        </button>
      ))}
      {custom === null ? (
        <button
          type="button"
          disabled={disabled}
          className={cn(chipClass, "inline-flex items-center gap-1 text-muted-foreground")}
          onClick={() => setCustom("")}
        >
          <Plus className="h-3 w-3" />
          직접 입력
        </button>
      ) : (
        <input
          autoFocus
          data-escape-local="true"
          className={cn(chipClass, "w-36 bg-background outline-hidden focus:ring-1 focus:ring-primary/40")}
          placeholder="#사유 입력 후 Enter"
          value={custom}
          maxLength={40}
          onChange={(e) => setCustom(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              submitCustom();
            } else if (e.key === "Escape") {
              e.preventDefault();
              setCustom(null);
            }
          }}
          onBlur={() => {
            if (!custom?.trim()) setCustom(null);
          }}
        />
      )}
    </div>
  );
}
