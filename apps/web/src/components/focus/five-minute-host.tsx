import * as React from "react";
import { Timer, X } from "lucide-react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui";
import { useTask } from "@/hooks/useTasks";
import { useFiveMinute } from "@/hooks/useFiveMinute";
import {
  formatCountdown,
  readFiveMinuteLink,
  remainingMs,
  useFiveMinuteRun,
  type FiveMinuteLink,
} from "@/lib/five-minute";

/** Re-renders every second while `active`. */
function useNow(active: boolean): number {
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    if (!active) return;
    const tick = () => setNow(Date.now());
    tick();
    const id = window.setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [active]);
  return now;
}

/** Reads a push deep link (`start5=1` / `five=check`) once and strips it. */
function useFiveMinuteLink(): [FiveMinuteLink, () => void] {
  const [link, setLink] = React.useState<FiveMinuteLink>(() =>
    typeof window === "undefined" ? null : readFiveMinuteLink(window.location.search)
  );
  React.useEffect(() => {
    if (!link) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("start5");
    url.searchParams.delete("five");
    url.searchParams.delete("task");
    window.history.replaceState(window.history.state, "", url.toString());
  }, [link]);
  return [link, () => setLink(null)];
}

/**
 * The "5분만" countdown pill, the "계속 / 여기까지" question when the five
 * minutes are up, and the "5분만 해 볼까요?" offer a start push opens.
 */
export function FiveMinuteHost() {
  const run = useFiveMinuteRun();
  const now = useNow(!!run);
  const { start, keepGoing, stopHere } = useFiveMinute();
  const [link, clearLink] = useFiveMinuteLink();
  const { data: linkedTask } = useTask(link?.taskId ?? "");
  const [busy, setBusy] = React.useState(false);

  const left = run ? remainingMs(run, now) : 0;
  const visible = typeof document === "undefined" || document.visibilityState === "visible";
  // The push from "5분 지났어요" lands here even if this tab lost the run.
  const checkFromLink = link?.action === "check" ? link.taskId : null;
  const checkTaskId = run && left === 0 && visible ? run.taskId : checkFromLink;
  const checkTitle = run?.taskId === checkTaskId ? run?.title : linkedTask?.title;
  const offer = link?.action === "offer" && linkedTask && !checkTaskId ? linkedTask : null;

  const answer = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
      clearLink();
    }
  };

  return (
    <>
      {run && left > 0 && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom,0px))] z-[60] flex justify-center px-4 lg:bottom-6"
        >
          <div className="flex min-h-11 max-w-full items-center gap-2 rounded-full border border-border bg-popover py-1 pl-3 pr-1 text-sm shadow-md">
            <Timer className="h-4 w-4 shrink-0 text-primary" />
            <span className="font-medium tabular-nums">{formatCountdown(left)}</span>
            <span className="min-w-0 truncate text-muted-foreground">{run.title}</span>
            <button
              type="button"
              aria-label="5분 카운트다운 닫기 (타이머는 계속)"
              onClick={() => void keepGoing()}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <Dialog
        open={!!checkTaskId}
        onOpenChange={(open) => {
          if (!open && !busy) void answer(keepGoing);
        }}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>5분 지났어요</DialogTitle>
            <DialogDescription>
              {checkTitle ? `${checkTitle} — ` : ""}계속할까요, 여기까지 할까요?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              variant="outline"
              className="min-h-11"
              disabled={busy}
              onClick={() => checkTaskId && void answer(() => stopHere(checkTaskId))}
            >
              여기까지
            </Button>
            <Button className="min-h-11" disabled={busy} onClick={() => void answer(keepGoing)}>
              계속
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!offer}
        onOpenChange={(open) => {
          if (!open) clearLink();
        }}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>5분만 해 볼까요?</DialogTitle>
            <DialogDescription>
              {offer?.title}
              {offer?.firstStep ? ` — 일단 ${offer.firstStep.replace(/^일단\s*/, "")}` : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button variant="outline" className="min-h-11" onClick={clearLink}>
              나중에
            </Button>
            <Button
              className="min-h-11"
              disabled={busy}
              onClick={() => offer && void answer(() => start({ id: offer.id, title: offer.title }))}
            >
              5분 시작
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
