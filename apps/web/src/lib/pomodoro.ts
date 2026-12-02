/**
 * Pomodoro cycle: focus N minutes, break M minutes, repeat. State is just the
 * phase, when it started and how long it runs, so a reload picks up where it
 * left off.
 */
export type PomodoroPhase = "focus" | "break";

export interface PomodoroState {
  phase: PomodoroPhase;
  /** epoch ms when this phase began */
  startedAt: number;
  targetMins: number;
  taskId: string;
  /** focus_sessions row for this phase, once it was recorded */
  sessionId?: string;
  /** completed focus phases in this run */
  cycles: number;
}

export const DEFAULT_POMODORO = { focusMins: 25, breakMins: 5 };

export function phaseSecondsLeft(state: Pick<PomodoroState, "startedAt" | "targetMins">, now: number): number {
  return Math.max(0, Math.ceil((state.startedAt + state.targetMins * 60_000 - now) / 1000));
}

export function isPhaseOver(state: Pick<PomodoroState, "startedAt" | "targetMins">, now: number): boolean {
  return phaseSecondsLeft(state, now) === 0;
}

/** The phase that follows: focus → break, break → focus (counting the cycle when a focus ends). */
export function nextPhase(
  state: PomodoroState,
  settings: { focusMins: number; breakMins: number },
  now: number
): PomodoroState {
  if (state.phase === "focus") {
    return {
      phase: "break",
      startedAt: now,
      targetMins: settings.breakMins,
      taskId: state.taskId,
      cycles: state.cycles + 1,
    };
  }
  return {
    phase: "focus",
    startedAt: now,
    targetMins: settings.focusMins,
    taskId: state.taskId,
    cycles: state.cycles,
  };
}

export function startFocus(taskId: string, settings: { focusMins: number }, now: number): PomodoroState {
  return { phase: "focus", startedAt: now, targetMins: settings.focusMins, taskId, cycles: 0 };
}

export function formatCountdown(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

const KEY = "open-sunsama:pomodoro";

export function loadPomodoro(): PomodoroState | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as PomodoroState;
    return v && (v.phase === "focus" || v.phase === "break") && typeof v.startedAt === "number" ? v : null;
  } catch {
    return null;
  }
}

export function savePomodoro(state: PomodoroState | null): void {
  try {
    if (state) localStorage.setItem(KEY, JSON.stringify(state));
    else localStorage.removeItem(KEY);
  } catch {
    // The cycle then runs only until reload.
  }
}
