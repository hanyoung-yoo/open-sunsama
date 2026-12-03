import { formatClockTime, uses24HourClock } from "./time-format";

/** Clock values are "HH:mm" strings (00:00–23:59), like a native time input. */

export function toMinutes(hhmm: string | null | undefined): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm ?? "");
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

export function fromMinutes(mins: number): string {
  const wrapped = ((Math.round(mins) % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** "오후 6:30" or "18:30", following the OS clock preference. */
export function formatClockValue(hhmm: string): string {
  const mins = toMinutes(hhmm);
  if (mins === null) return "";
  return formatClockTime(new Date(2000, 0, 1, Math.floor(mins / 60), mins % 60));
}

/** Every `step` minutes across the day: ["00:00", "00:15", ...]. */
export function clockOptions(step = 15): string[] {
  const out: string[] = [];
  for (let m = 0; m < 1440; m += step) out.push(fromMinutes(m));
  return out;
}

/** Index of the option closest to `hhmm` (or -1). */
export function nearestOptionIndex(options: string[], hhmm: string | null): number {
  const target = toMinutes(hhmm);
  if (target === null || options.length === 0) return -1;
  let best = 0;
  let bestDiff = Infinity;
  options.forEach((o, i) => {
    const diff = Math.abs((toMinutes(o) ?? 0) - target);
    if (diff < bestDiff) {
      best = i;
      bestDiff = diff;
    }
  });
  return best;
}

/**
 * Parse what someone typed into a time field. Accepts:
 * "1830", "630", "6", "18:30", "6.30", "6:30pm", "6p", "오후 6:30", "오후 6시 30분", "6시 반".
 *
 * Without 오전/오후 (am/pm), an hour 1–11 keeps the half of the day of `current`
 * when `inferPeriod` is on (12-hour clock), so retyping the minutes of "오후 6:03"
 * as "630" stays in the evening. A leading zero ("0630") or an hour ≥ 13 is read
 * as a 24-hour time. Returns "HH:mm" or null when the text isn't a time.
 */
export function parseClockInput(
  text: string,
  current?: string | null,
  inferPeriod: boolean = !uses24HourClock()
): string | null {
  let s = text.trim().toLowerCase().replace(/\s+/g, "");
  if (!s) return null;

  let period: "am" | "pm" | null = null;
  if (/오후|저녁|밤|p\.?m\.?/.test(s)) period = "pm";
  else if (/오전|새벽|아침|a\.?m\.?/.test(s)) period = "am";
  s = s.replace(/오후|저녁|밤|오전|새벽|아침|[ap]\.?m\.?/g, "");
  const trailing = /^(.*\d)([ap])$/.exec(s);
  if (trailing) {
    period = trailing[2] === "p" ? "pm" : "am";
    s = trailing[1]!;
  }

  s = s.replace(/시반$/, ":30").replace(/시/, ":").replace(/분$/, "").replace(/\./, ":");

  let hourText: string;
  let minuteText: string;
  if (s.includes(":")) {
    const parts = s.split(":");
    if (parts.length !== 2) return null;
    hourText = parts[0]!;
    minuteText = parts[1] || "0";
  } else if (/^\d{1,2}$/.test(s)) {
    hourText = s;
    minuteText = "0";
  } else if (/^\d{3}$/.test(s)) {
    hourText = s.slice(0, 1);
    minuteText = s.slice(1);
  } else if (/^\d{4}$/.test(s)) {
    hourText = s.slice(0, 2);
    minuteText = s.slice(2);
  } else {
    return null;
  }
  if (!/^\d{1,2}$/.test(hourText) || !/^\d{1,2}$/.test(minuteText)) return null;

  let hour = Number(hourText);
  const minute = Number(minuteText);
  if (minute > 59) return null;

  if (period) {
    if (hour > 12) return null;
    hour = period === "pm" ? (hour % 12) + 12 : hour % 12;
  } else {
    if (hour > 23) return null;
    const literal24 = hourText.startsWith("0") || hour >= 13 || hour === 12;
    const currentMins = toMinutes(current);
    if (inferPeriod && !literal24 && hour >= 1 && currentMins !== null && currentMins >= 720) {
      hour += 12;
    }
  }

  return fromMinutes(hour * 60 + minute);
}
