import * as React from "react";
import type { Task, UserPreferences } from "@open-sunsama/types";
import { getApi } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { useTaskTimerToggle } from "@/hooks/useTaskTimerToggle";
import { DEFAULT_PREFERENCES } from "@/lib/themes";
import {
  DEFAULT_POMODORO,
  isPhaseOver,
  loadPomodoro,
  nextPhase,
  phaseSecondsLeft,
  savePomodoro,
  startFocus,
  type PomodoroState,
} from "@/lib/pomodoro";

/** A short two-tone chime; no audio file needed. */
function chime(kind: "break" | "focus") {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const freqs = kind === "break" ? [660, 880] : [880, 660];
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = f;
      gain.gain.setValueAtTime(0.15, ctx.currentTime + i * 0.22);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.22 + 0.2);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.22);
      osc.stop(ctx.currentTime + i * 0.22 + 0.2);
    });
    setTimeout(() => void ctx.close(), 800);
  } catch {
    // Sound is a nicety.
  }
}

function notify(title: string, body: string) {
  try {
    if ("Notification" in window && Notification.permission === "granted") {
      new Notification(title, { body, silent: true });
    }
  } catch {
    // Some browsers only allow notifications from a service worker.
  }
}

/**
 * Runs the focus → break cycle for one task. The task's own timer runs only
 * during focus phases: it pauses for a break and resumes with the next focus.
 * Every phase is recorded as a focus session.
 */
export function usePomodoro(task: Task) {
  const { user, updateUser } = useAuth();
  const toggleTimer = useTaskTimerToggle();
  const settings = { ...DEFAULT_POMODORO, ...(user?.preferences?.pomodoro ?? {}) };
  const [state, setState] = React.useState<PomodoroState | null>(() => {
    const saved = loadPomodoro();
    return saved && saved.taskId === task.id ? saved : null;
  });
  const [now, setNow] = React.useState(() => Date.now());
  const taskRef = React.useRef(task);
  taskRef.current = task;
  const advancing = React.useRef(false);

  const set = React.useCallback((next: PomodoroState | null) => {
    setState(next);
    savePomodoro(next);
  }, []);

  const record = React.useCallback(async (next: PomodoroState) => {
    try {
      const s = await getApi().focusSessions.start({
        taskId: next.taskId,
        kind: next.phase,
        targetMins: next.targetMins,
        startedAt: new Date(next.startedAt).toISOString(),
      });
      return s.id;
    } catch {
      return undefined;
    }
  }, []);

  const finish = React.useCallback(async (s: PomodoroState, status: "completed" | "cancelled") => {
    if (!s.sessionId) return;
    try {
      await getApi().focusSessions.finish(s.sessionId, status);
    } catch {
      // The cycle goes on even if the record can't be saved.
    }
  }, []);

  const ensureTimer = React.useCallback(
    (shouldRun: boolean) => {
      const running = !!taskRef.current.timerStartedAt;
      if (running !== shouldRun) void toggleTimer(taskRef.current.id);
    },
    [toggleTimer]
  );

  const start = React.useCallback(async () => {
    if ("Notification" in window && Notification.permission === "default") {
      void Notification.requestPermission();
    }
    const s = startFocus(task.id, settings, Date.now());
    set(s);
    ensureTimer(true);
    const sessionId = await record(s);
    set({ ...s, sessionId });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task.id, settings.focusMins, set, ensureTimer, record]);

  const stop = React.useCallback(async () => {
    if (!state) return;
    await finish(state, "cancelled");
    set(null);
    ensureTimer(false);
  }, [state, finish, set, ensureTimer]);

  const advance = React.useCallback(
    async (status: "completed" | "cancelled") => {
      if (!state || advancing.current) return;
      advancing.current = true;
      try {
        await finish(state, status);
        const next = nextPhase(state, settings, Date.now());
        set(next);
        ensureTimer(next.phase === "focus");
        if (status === "completed") {
          chime(next.phase);
          notify(
            next.phase === "break" ? "Time for a break" : "Back to focus",
            next.phase === "break"
              ? `${state.targetMins} minutes done. Rest for ${next.targetMins}.`
              : "Break's over. Next focus block starts now."
          );
        }
        const sessionId = await record(next);
        set({ ...next, sessionId });
      } finally {
        advancing.current = false;
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state, settings.focusMins, settings.breakMins, finish, set, ensureTimer, record]
  );

  // One tick a second while a cycle runs; a finished phase rolls into the next.
  React.useEffect(() => {
    if (!state) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [state]);
  React.useEffect(() => {
    if (state && isPhaseOver(state, now)) void advance("completed");
  }, [state, now, advance]);

  const saveSettings = (patch: Partial<typeof DEFAULT_POMODORO>) => {
    const merged: UserPreferences = {
      ...DEFAULT_PREFERENCES,
      ...(user?.preferences ?? {}),
      pomodoro: { ...settings, ...patch },
    };
    void updateUser({ preferences: merged });
  };

  return {
    state,
    settings,
    secondsLeft: state ? phaseSecondsLeft(state, now) : settings.focusMins * 60,
    start,
    stop,
    skip: () => advance("cancelled"),
    saveSettings,
  };
}
