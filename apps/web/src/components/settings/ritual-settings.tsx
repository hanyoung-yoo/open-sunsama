import * as React from "react";
import type { UserPreferences } from "@open-sunsama/types";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, Input } from "@/components/ui";
import { useAuth } from "@/hooks/useAuth";
import { DEFAULT_PREFERENCES } from "@/lib/themes";
import { toast } from "@/hooks/use-toast";
import { DEFAULT_WORKLOAD_THRESHOLD } from "@/lib/planning";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DEFAULT_HOURS = { start: "09:00", end: "18:00" };

/** Workload limit, working hours and ritual times; the planning ritual reads these. */
export function RitualSettings() {
  const { user, updateUser } = useAuth();
  const prefs = user?.preferences;

  const save = (patch: Partial<UserPreferences>) => {
    const merged: UserPreferences = { ...DEFAULT_PREFERENCES, ...(prefs ?? {}), ...patch };
    void updateUser({ preferences: merged }).catch(() =>
      toast({ title: "설정을 저장하지 못했어요", variant: "destructive" })
    );
  };

  const hours = prefs?.workingHours;
  const usingPerDay = !!hours && Object.keys(hours).length > 0;
  const dayHours = (i: number) =>
    hours?.[String(i)] ??
    (usingPerDay
      ? undefined
      : i >= 1 && i <= 5
        ? {
            start: `${String(prefs?.workStartHour ?? 9).padStart(2, "0")}:00`,
            end: `${String(prefs?.workEndHour ?? 18).padStart(2, "0")}:00`,
          }
        : undefined);

  const setDay = (i: number, value: { start: string; end: string } | null) => {
    const base: Record<string, { start: string; end: string }> = usingPerDay
      ? { ...hours }
      : Object.fromEntries(
          DAYS.map((_, d) => [String(d), dayHours(d)] as const).filter(([, v]) => v) as [string, { start: string; end: string }][]
        );
    if (value) base[String(i)] = value;
    else delete base[String(i)];
    // An empty map would fall back to "every day", so keep at least a marker day off.
    save({ workingHours: base });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>하루 계획·마무리</CardTitle>
        <CardDescription>
          하루 계획과 하루 마무리 루틴에 쓰는 한도와 시간이에요.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <label className="flex items-center justify-between gap-4 text-sm">
          <span>하루 업무량 한도(시간)</span>
          <Input
            type="number"
            min={0.5}
            max={24}
            step={0.5}
            className="h-8 w-24"
            defaultValue={(prefs?.workloadThresholdMins ?? DEFAULT_WORKLOAD_THRESHOLD) / 60}
            key={prefs?.workloadThresholdMins}
            onBlur={(e) => {
              const mins = Math.round(Number(e.target.value) * 60);
              if (mins >= 30 && mins <= 1440 && mins !== prefs?.workloadThresholdMins) save({ workloadThresholdMins: mins });
            }}
            aria-label="하루 업무량 한도(시간)"
          />
        </label>

        <div>
          <p className="mb-2 text-sm">근무 시간</p>
          <ul className="space-y-1.5">
            {DAYS.map((name, i) => {
              const h = dayHours(i);
              return (
                <li key={name} className="flex items-center gap-3 text-sm">
                  <label className="flex w-16 items-center gap-2">
                    <input
                      type="checkbox"
                      checked={!!h}
                      onChange={(e) => setDay(i, e.target.checked ? DEFAULT_HOURS : null)}
                      aria-label={`${name} 근무`}
                    />
                    {name}
                  </label>
                  {h ? (
                    <>
                      <Input type="time" className="h-8 w-28" value={h.start} onChange={(e) => e.target.value && setDay(i, { ...h, start: e.target.value })} aria-label={`${name} 시작`} />
                      <span className="text-muted-foreground">~</span>
                      <Input type="time" className="h-8 w-28" value={h.end} onChange={(e) => e.target.value && setDay(i, { ...h, end: e.target.value })} aria-label={`${name} 종료`} />
                    </>
                  ) : (
                    <span className="text-muted-foreground">쉬는 날</span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <TimeField label="하루 계획 알림 시간" value={prefs?.dailyPlanningTime ?? "09:00"} onChange={(v) => save({ dailyPlanningTime: v })} />
          <TimeField label="하루 마무리 시간" value={prefs?.shutdownTime ?? "17:30"} onChange={(v) => save({ shutdownTime: v })} />
        </div>
      </CardContent>
    </Card>
  );
}

function TimeField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex items-center justify-between gap-4 text-sm">
      <span>{label}</span>
      <Input type="time" className="h-8 w-28" value={value} onChange={(e) => e.target.value && onChange(e.target.value)} aria-label={label} />
    </label>
  );
}
