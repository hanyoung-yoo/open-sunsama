import * as React from "react";
import { format } from "date-fns";
import { ko } from "date-fns/locale";
import { Check, ChevronDown, ChevronRight, Trash2 } from "lucide-react";
import type { TimeBlock } from "@open-sunsama/types";
import { Button } from "@/components/ui";
import {
  useConfirmDraft,
  useConfirmDrafts,
  useDeleteDrafts,
} from "@/hooks/useMetacognition";
import { useDeleteTimeBlock } from "@/hooks/useTimeBlockMutations";
import { DRAFT_LABEL, DRAFT_LIST_FOLD_AT, DraftTag, draftGroups } from "./draft-block";

/**
 * "초안 N개 · 모두 확정 · 모두 지우기" for each visible day that has draft
 * blocks (proposed by a planning agent), with one line per draft under it
 * to confirm or delete that draft alone. Confirming writes it to the
 * linked calendar; until then nothing leaves the app.
 */
export function DraftsBar({ timeBlocks }: { timeBlocks: TimeBlock[] }) {
  const days = React.useMemo(() => draftGroups(timeBlocks), [timeBlocks]);
  const confirmAll = useConfirmDrafts();
  const removeAll = useDeleteDrafts();
  const confirmOne = useConfirmDraft();
  const removeOne = useDeleteTimeBlock();
  // Days the user folded or unfolded; the rest follow DRAFT_LIST_FOLD_AT.
  const [openByDate, setOpenByDate] = React.useState<Record<string, boolean>>({});
  if (days.length === 0) return null;
  const busy =
    confirmAll.isPending || removeAll.isPending || confirmOne.isPending || removeOne.isPending;
  return (
    <div className="flex flex-col gap-1 px-3 pb-2 sm:px-4" data-testid="drafts-bar">
      {days.map(({ date, drafts }) => {
        const count = drafts.length;
        const open = openByDate[date] ?? count <= DRAFT_LIST_FOLD_AT;
        return (
          <div
            key={date}
            className="rounded-md border border-dashed border-border bg-muted/40 text-xs"
          >
            <div className="flex items-center gap-2 px-2.5 py-1.5">
              <button
                type="button"
                className="flex min-w-0 flex-1 items-center gap-1 truncate text-left"
                aria-expanded={open}
                aria-label={`${format(new Date(`${date}T00:00:00`), "M월 d일", { locale: ko })} 초안 목록 ${open ? "접기" : "펼치기"}`}
                onClick={() => setOpenByDate((prev) => ({ ...prev, [date]: !open }))}
              >
                {open ? (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                )}
                <span className="min-w-0 truncate">
                  <span className="font-medium">{DRAFT_LABEL} {count}개</span>
                  <span className="text-muted-foreground"> · {format(new Date(`${date}T00:00:00`), "M월 d일 (EEE)", { locale: ko })} · 확정 전까지 구글 캘린더에 쓰지 않아요</span>
                </span>
              </button>
              <Button size="sm" className="h-7" disabled={busy} onClick={() => confirmAll.mutate(date)}>
                <Check className="h-3.5 w-3.5" />
                모두 확정
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-muted-foreground"
                disabled={busy}
                onClick={() => {
                  if (window.confirm(`${count}개의 초안을 지울까요?`)) removeAll.mutate(date);
                }}
              >
                <Trash2 className="h-3.5 w-3.5" />
                모두 지우기
              </Button>
            </div>
            {open && (
              <ul className="border-t border-dashed border-border px-2.5 py-1" data-testid="drafts-bar-list">
                {drafts.map((draft) => (
                  <li key={draft.id} className="flex items-center gap-2 py-0.5 pl-5">
                    <span className="min-w-0 flex-1 truncate">
                      {draft.replacesBlockId && <DraftTag replaces />}
                      {draft.title}
                      <span className="text-muted-foreground">
                        {" · "}
                        {format(new Date(draft.startTime), "HH:mm")}–{format(new Date(draft.endTime), "HH:mm")}
                      </span>
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-6 px-2 text-xs"
                      disabled={busy}
                      aria-label={`${draft.title} 초안 확정`}
                      onClick={() => confirmOne.mutate(draft.id)}
                    >
                      확정
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 px-2 text-xs text-muted-foreground"
                      disabled={busy}
                      aria-label={`${draft.title} 초안 지우기`}
                      onClick={() => removeOne.mutate(draft.id)}
                    >
                      지우기
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}
