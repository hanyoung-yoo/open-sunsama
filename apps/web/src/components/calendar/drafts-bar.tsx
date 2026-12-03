import * as React from "react";
import { format } from "date-fns";
import { ko } from "date-fns/locale";
import { Check, Trash2 } from "lucide-react";
import type { TimeBlock } from "@open-sunsama/types";
import { Button } from "@/components/ui";
import { useConfirmDrafts, useDeleteDrafts } from "@/hooks/useMetacognition";
import { DRAFT_LABEL, draftsByDate } from "./draft-block";

/**
 * "초안 N개 · 모두 확정 · 모두 지우기" for each visible day that has draft
 * blocks (proposed by a planning agent). Confirming writes them to the
 * linked calendar; until then nothing leaves the app.
 */
export function DraftsBar({ timeBlocks }: { timeBlocks: TimeBlock[] }) {
  const days = React.useMemo(() => draftsByDate(timeBlocks), [timeBlocks]);
  const confirm = useConfirmDrafts();
  const remove = useDeleteDrafts();
  if (days.length === 0) return null;
  const busy = confirm.isPending || remove.isPending;
  return (
    <div className="flex flex-col gap-1 px-3 pb-2 sm:px-4" data-testid="drafts-bar">
      {days.map(([date, count]) => (
        <div
          key={date}
          className="flex items-center gap-2 rounded-md border border-dashed border-border bg-muted/40 px-2.5 py-1.5 text-xs"
        >
          <span className="min-w-0 flex-1 truncate">
            <span className="font-medium">{DRAFT_LABEL} {count}개</span>
            <span className="text-muted-foreground"> · {format(new Date(`${date}T00:00:00`), "M월 d일 (EEE)", { locale: ko })} · 확정 전까지 구글 캘린더에 쓰지 않아요</span>
          </span>
          <Button size="sm" className="h-7" disabled={busy} onClick={() => confirm.mutate(date)}>
            <Check className="h-3.5 w-3.5" />
            모두 확정
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-muted-foreground"
            disabled={busy}
            onClick={() => {
              if (window.confirm(`${count}개의 초안을 지울까요?`)) remove.mutate(date);
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            모두 지우기
          </Button>
        </div>
      ))}
    </div>
  );
}
