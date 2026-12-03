import { format } from "date-fns";
import type { TimeBlock } from "@open-sunsama/types";

/** Shared look for draft (proposed, not yet confirmed) time blocks. */
export const DRAFT_LABEL = "초안";

/** Dashed outline and see-through fill: a plan that isn't real yet. */
export const DRAFT_BLOCK_CLASS = "border-2 border-dashed opacity-60";

/** "초안", or "↪ 이동" for a re-plan draft that replaces a confirmed block. */
export function DraftTag({ replaces = false }: { replaces?: boolean }) {
  return (
    <span className="mr-1 inline-block rounded-sm bg-foreground/10 px-1 align-[1px] text-[9px] font-semibold leading-3 text-foreground">
      {replaces ? REPLAN_LABEL : DRAFT_LABEL}
    </span>
  );
}

export const REPLAN_LABEL = "↪ 이동";

/** Tooltip line for a re-plan draft: which block it moves. */
export function replanHint(
  draft: Pick<TimeBlock, "replacesBlockId">,
  blocks: Pick<TimeBlock, "id" | "startTime" | "endTime">[]
): string | null {
  if (!draft.replacesBlockId) return null;
  const original = blocks.find((b) => b.id === draft.replacesBlockId);
  if (!original) return "기존 블록을 대체해요";
  return `${format(new Date(original.startTime), "HH:mm")}–${format(new Date(original.endTime), "HH:mm")} 블록을 여기로 옮겨요`;
}

/** Drafts per local date (YYYY-MM-DD), dates in order, drafts by start time. */
export function draftGroups<T extends Pick<TimeBlock, "isDraft" | "startTime">>(
  blocks: T[]
): Array<{ date: string; drafts: T[] }> {
  const groups = new Map<string, T[]>();
  for (const b of blocks) {
    if (!b.isDraft) continue;
    const day = format(new Date(b.startTime), "yyyy-MM-dd");
    const list = groups.get(day);
    if (list) list.push(b);
    else groups.set(day, [b]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, drafts]) => ({
      date,
      drafts: [...drafts].sort(
        (x, y) => new Date(x.startTime).getTime() - new Date(y.startTime).getTime()
      ),
    }));
}

/** Draft counts per local date (YYYY-MM-DD), in date order. */
export function draftsByDate(blocks: Pick<TimeBlock, "isDraft" | "startTime">[]): Array<[string, number]> {
  return draftGroups(blocks).map(({ date, drafts }) => [date, drafts.length]);
}

/** A day with more drafts than this starts with its list folded. */
export const DRAFT_LIST_FOLD_AT = 4;
