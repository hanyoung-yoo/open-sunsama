import * as React from "react";
import { Target } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useAuth } from "@/hooks/useAuth";
import { useObjectives } from "@/hooks/useObjectives";
import { weekStartOf } from "@/lib/week";

/** A task's weekly objective: shows the current one and lets you pick from this week's. */
export function ObjectiveField({
  value,
  onChange,
  className,
}: {
  value: string | null | undefined;
  onChange: (objectiveId: string | null) => void;
  className?: string;
}) {
  const { user } = useAuth();
  const weekStart = weekStartOf(new Date(), user?.preferences?.weekStartsOn ?? 1);
  const { data: objectives = [] } = useObjectives(weekStart);
  const [open, setOpen] = React.useState(false);
  const current = objectives.find((o) => o.id === value);
  if (objectives.length === 0 && !value) return null;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className={className} aria-label={current ? `Objective: ${current.text}` : "Set objective"}>
          <Target className="h-3.5 w-3.5" />
          <span className="max-w-[9rem] truncate">{current ? current.text : value ? "Objective" : "Objective"}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-1" align="start">
        {objectives.map((o) => (
          <button
            key={o.id}
            type="button"
            onClick={() => {
              onChange(o.id);
              setOpen(false);
            }}
            className="flex w-full rounded px-2 py-1.5 text-left text-sm hover:bg-accent"
          >
            {o.text}
          </button>
        ))}
        {value && (
          <button
            type="button"
            onClick={() => {
              onChange(null);
              setOpen(false);
            }}
            className="w-full rounded px-2 py-1.5 text-left text-sm text-muted-foreground hover:bg-accent"
          >
            No objective
          </button>
        )}
      </PopoverContent>
    </Popover>
  );
}
