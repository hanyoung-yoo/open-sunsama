import * as React from "react";
import { Link } from "@tanstack/react-router";
import { X } from "lucide-react";
import { format } from "date-fns";
import { useAuth } from "@/hooks/useAuth";
import { useDailyPlan, useDailyWrap } from "@/hooks/useRituals";

const dismissKey = (kind: string, date: string) => `open-sunsama-ritual-${kind}-${date}`;

function readDismissed(key: string): boolean {
  try {
    return localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function nowMinutes(): number {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
}

function clockMinutes(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const [h = "0", m = "0"] = value.split(":");
  return Number(h) * 60 + Number(m);
}

/**
 * A nudge on the board: plan the day in the morning until it's planned, and
 * shut the day down once the shutdown time has passed.
 */
export function RitualBanner() {
  const { user } = useAuth();
  const today = format(new Date(), "yyyy-MM-dd");
  const { data: plan, isSuccess: planLoaded } = useDailyPlan(today);
  const { data: wrap, isSuccess: wrapLoaded } = useDailyWrap(today);
  const [, bump] = React.useState(0);

  const shutdownTime =
    nowMinutes() >= clockMinutes(user?.preferences?.shutdownTime, 17 * 60 + 30);

  let kind: "plan" | "shutdown" | null = null;
  if (!shutdownTime && planLoaded && !plan?.completedAt) kind = "plan";
  else if (shutdownTime && wrapLoaded && !wrap) kind = "shutdown";
  if (!kind || readDismissed(dismissKey(kind, today))) return null;

  const dismiss = () => {
    try {
      localStorage.setItem(dismissKey(kind!, today), "1");
    } catch {
      // Dismissal then lasts until reload.
    }
    bump((n) => n + 1);
  };
  const linkClass =
    "rounded-md bg-primary px-3 py-1 text-xs font-medium text-primary-foreground";

  return (
    <div
      role="status"
      className="mx-3 mb-2 flex items-center gap-3 rounded-lg border border-primary/30 bg-primary/10 px-4 py-2 text-sm sm:mx-4"
    >
      <span className="flex-1">
        {kind === "plan" ? "Start the day by planning it." : "Time to shut the day down."}
      </span>
      {kind === "plan" ? (
        <Link to="/app/plan/$date" params={{ date: today }} className={linkClass}>
          Plan my day
        </Link>
      ) : (
        <Link to="/app/shutdown/$date" params={{ date: today }} className={linkClass}>
          Shut down
        </Link>
      )}
      <button type="button" onClick={dismiss} aria-label="Dismiss" className="text-muted-foreground hover:text-foreground">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
