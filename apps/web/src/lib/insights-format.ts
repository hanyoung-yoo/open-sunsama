/** Display helpers for the weekly metacognition dashboard. */
import { addDays, format, parseISO } from "date-fns";
import { ko } from "date-fns/locale";

/** 0.834 → "83%"; null → "–". */
export function pct(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "–";
  return `${Math.round(value * 100)}%`;
}

/** The date whose week (Mon–Sun) best matches a week that may start on Sunday. */
export function insightsAnchor(weekStart: string): string {
  return format(addDays(parseISO(weekStart), 3), "yyyy-MM-dd");
}

export function weekdayLabel(date: string): string {
  return format(parseISO(date), "EEEEE", { locale: ko });
}

export function shortDate(date: string): string {
  return format(parseISO(date), "M/d", { locale: ko });
}

/** Direction of the latest accuracy change: lower error is better. */
export function accuracyTrend(
  weeks: Array<{ meanError: number | null }>
): "better" | "worse" | "same" | null {
  const known = weeks.filter((w) => w.meanError !== null) as Array<{ meanError: number }>;
  if (known.length < 2) return null;
  const last = known[known.length - 1]!.meanError;
  const prev = known[known.length - 2]!.meanError;
  if (Math.abs(last - prev) < 0.01) return "same";
  return last < prev ? "better" : "worse";
}
