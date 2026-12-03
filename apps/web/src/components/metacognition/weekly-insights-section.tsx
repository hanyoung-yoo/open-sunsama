import * as React from "react";
import { Ban } from "lucide-react";
import type { ChipCount, StartRate, WeeklyInsights } from "@open-sunsama/types";
import { Button, Skeleton } from "@/components/ui";
import { useWeeklyInsights } from "@/hooks/useMetacognition";
import { accuracyTrend, insightsAnchor, pct, shortDate, weekdayLabel } from "@/lib/insights-format";
import { cn } from "@/lib/utils";
import { WontDoDialog } from "./wont-do-dialog";

/**
 * The weekly metacognition review: completion per day, why things slipped,
 * how close estimates were, and what keeps getting carried over.
 */
export function WeeklyInsightsSection({ weekStart }: { weekStart: string }) {
  const { data, isLoading } = useWeeklyInsights(insightsAnchor(weekStart));
  const [wontDoOpen, setWontDoOpen] = React.useState(false);

  return (
    <section className="mb-8 space-y-5" data-testid="weekly-insights">
      <div className="flex items-baseline justify-between">
        <h3 className="text-sm font-medium">메타인지 리뷰</h3>
        {data && (
          <span className="text-xs text-muted-foreground">
            {shortDate(data.weekStart)}–{shortDate(data.weekEnd)} · {data.timezone}
          </span>
        )}
      </div>
      {isLoading || !data ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <>
          <CompletionByDay data={data} />
          {data.startRate && <StartRateCard startRate={data.startRate} />}
          <TopReasons data={data} />
          <Accuracy data={data} />
          <MostRolled data={data} onShowWontDo={() => setWontDoOpen(true)} />
        </>
      )}
      <WontDoDialog open={wontDoOpen} onOpenChange={setWontDoOpen} />
    </section>
  );
}

function CompletionByDay({ data }: { data: WeeklyInsights }) {
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between text-[13px]">
        <span className="text-muted-foreground">요일별 달성률</span>
        <span className="tabular-nums">
          <span className="font-semibold">{pct(data.totals.rate)}</span>
          <span className="text-muted-foreground">
            {" "}
            · 완료 {data.totals.completed}/{data.totals.planned - data.totals.wontDo}
            {data.totals.wontDo > 0 && ` · Won't do ${data.totals.wontDo}`}
          </span>
        </span>
      </div>
      <div className="grid grid-cols-7 gap-1.5" role="list" aria-label="요일별 달성률">
        {data.days.map((d) => (
          <div key={d.date} role="listitem" className="flex flex-col items-center gap-1" title={`${d.date} · 완료 ${d.completed}/${d.planned - d.wontDo}`}>
            <div className="relative h-16 w-full overflow-hidden rounded-md bg-muted">
              <div
                className="absolute inset-x-0 bottom-0 rounded-md bg-primary/80"
                style={{ height: `${Math.round((d.rate ?? 0) * 100)}%` }}
              />
            </div>
            <span className="text-[11px] text-muted-foreground">{weekdayLabel(d.date)}</span>
            <span className="text-[11px] tabular-nums">{pct(d.rate)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Planned blocks that actually got started on time (±10 min). */
function StartRateCard({ startRate }: { startRate: StartRate }) {
  return (
    <div className="rounded-lg border border-border/60 px-3 py-2.5" data-testid="start-rate">
      <div className="mb-2 flex items-baseline justify-between text-[13px]">
        <span className="text-muted-foreground">제때 시작한 블록 (±10분)</span>
        <span className="tabular-nums">
          <span className="font-semibold">{pct(startRate.rate)}</span>
          <span className="text-muted-foreground"> · {startRate.onTime}/{startRate.total}</span>
        </span>
      </div>
      {startRate.total === 0 ? (
        <p className="text-xs text-muted-foreground">
          할 일과 연결된 확정 블록이 지나가면 여기에 쌓여요.
        </p>
      ) : (
        <div className="grid grid-cols-7 gap-1.5" role="list" aria-label="요일별 시작률">
          {startRate.days.map((d) => (
            <div
              key={d.date}
              role="listitem"
              className="flex flex-col items-center gap-1"
              title={`${d.date} · 제때 시작 ${d.onTime}/${d.total}`}
            >
              <div className="relative h-2 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="absolute inset-y-0 left-0 rounded-full bg-primary/80"
                  style={{ width: `${Math.round((d.rate ?? 0) * 100)}%` }}
                />
              </div>
              <span className="text-[11px] text-muted-foreground">{weekdayLabel(d.date)}</span>
              <span className="text-[11px] tabular-nums">{d.total ? pct(d.rate) : "–"}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const REASON_GROUPS: Array<[keyof WeeklyInsights["topReasons"], string]> = [
  ["late", "지연"],
  ["incomplete", "미완료"],
  ["wont_do", "Won't do"],
];

function TopReasons({ data }: { data: WeeklyInsights }) {
  return (
    <div>
      <div className="mb-2 text-[13px] text-muted-foreground">사유 Top 3</div>
      <div className="grid gap-2 sm:grid-cols-3">
        {REASON_GROUPS.map(([kind, label]) => (
          <ReasonList key={kind} label={label} items={data.topReasons[kind]} />
        ))}
      </div>
    </div>
  );
}

function ReasonList({ label, items }: { label: string; items: ChipCount[] }) {
  return (
    <div className="rounded-lg border border-border/60 px-3 py-2">
      <div className="mb-1 text-xs font-medium">{label}</div>
      {items.length === 0 ? (
        <p className="text-xs text-muted-foreground">기록 없음</p>
      ) : (
        <ol className="space-y-0.5">
          {items.map((c) => (
            <li key={c.chip} className="flex items-center justify-between text-xs">
              <span className="truncate">#{c.chip}</span>
              <span className="tabular-nums text-muted-foreground">{c.count}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function Accuracy({ data }: { data: WeeklyInsights }) {
  const max = Math.max(0.5, ...data.accuracy.map((w) => w.meanError ?? 0));
  const thisWeek = data.accuracy[data.accuracy.length - 1];
  const trend = accuracyTrend(data.accuracy);
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between text-[13px]">
        <span className="text-muted-foreground">추정 오차 추이 (최근 8주, |실제−예상|/예상)</span>
        <span className="tabular-nums">
          <span className="font-semibold">{pct(thisWeek?.meanError)}</span>
          {trend && (
            <span className={cn("ml-1 text-xs", trend === "better" ? "text-emerald-600 dark:text-emerald-500" : trend === "worse" ? "text-amber-600 dark:text-amber-500" : "text-muted-foreground")}>
              {trend === "better" ? "개선" : trend === "worse" ? "악화" : "유지"}
            </span>
          )}
        </span>
      </div>
      <div className="flex h-16 items-end gap-1.5" role="list" aria-label="주별 추정 오차">
        {data.accuracy.map((w, i) => (
          <div
            key={w.weekStart}
            role="listitem"
            className="flex flex-1 flex-col items-center gap-1"
            title={`${w.weekStart} 주 · ${w.samples}개 · 평균 오차 ${pct(w.meanError)}`}
          >
            <div className="flex h-12 w-full items-end">
              <div
                className={cn(
                  "w-full rounded-sm",
                  w.meanError === null ? "h-px bg-border" : i === data.accuracy.length - 1 ? "bg-primary/80" : "bg-muted-foreground/30"
                )}
                style={w.meanError === null ? undefined : { height: `${Math.max(4, (w.meanError / max) * 100)}%` }}
              />
            </div>
            <span className="text-[10px] tabular-nums text-muted-foreground">{shortDate(w.weekStart)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function MostRolled({ data, onShowWontDo }: { data: WeeklyInsights; onShowWontDo: () => void }) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between text-[13px]">
        <span className="text-muted-foreground">이월이 많은 할 일</span>
        <Button variant="ghost" size="sm" onClick={onShowWontDo}>
          <Ban className="h-3.5 w-3.5" />
          Won't do 보기
        </Button>
      </div>
      {data.mostRolled.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border/60 px-3 py-4 text-center text-xs text-muted-foreground">
          계속 밀리는 할 일이 없어요.
        </p>
      ) : (
        <ul className="divide-y divide-border/60 rounded-lg border border-border/60">
          {data.mostRolled.map((t) => (
            <li key={t.id} className="flex items-center gap-2 px-3 py-1.5 text-sm">
              <span className="min-w-0 flex-1 truncate">{t.title}</span>
              <span className="shrink-0 text-xs tabular-nums text-muted-foreground">이월 {t.rolloverCount}회</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
