import { Link } from "@tanstack/react-router";
import { format, parse } from "date-fns";
import { useDailyWraps } from "@/hooks/useRituals";
import { formatMins } from "@/lib/planning";

/** Past daily shutdowns, newest first, plus a way to start today's. */
export default function ShutdownListPage() {
  const { data: wraps = [], isLoading } = useDailyWraps();
  const today = format(new Date(), "yyyy-MM-dd");
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6">
      <div className="mb-5 flex items-center justify-between">
        <h2 className="text-xl font-semibold">하루 마무리 기록</h2>
        <Link to="/app/shutdown/$date" params={{ date: today }} className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground">
          오늘 마무리하기
        </Link>
      </div>
      {isLoading ? (
        <p className="text-sm text-muted-foreground">불러오는 중…</p>
      ) : wraps.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border/60 px-3 py-8 text-center text-sm text-muted-foreground">아직 하루 마무리 기록이 없어요.</p>
      ) : (
        <ul className="divide-y divide-border/60 rounded-lg border border-border/60">
          {wraps.map((w) => (
            <li key={w.id}>
              <Link to="/app/shutdown/$date" params={{ date: w.date }} className="flex items-start gap-3 px-3 py-3 hover:bg-accent/40">
                <span className="text-xl">{w.emoji ?? "·"}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{format(parse(w.date, "yyyy-MM-dd", new Date()), "M월 d일 (EEE)")}</span>
                  {w.notes && <span className="line-clamp-2 text-sm text-muted-foreground">{w.notes}</span>}
                </span>
                <span className="text-xs tabular-nums text-muted-foreground">작업 {formatMins(w.actualMins)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
