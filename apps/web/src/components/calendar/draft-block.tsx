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

/** Draft counts per local date (YYYY-MM-DD), in date order. */
export function draftsByDate(blocks: Pick<TimeBlock, "isDraft" | "startTime">[]): Array<[string, number]> {
  const counts = new Map<string, number>();
  for (const b of blocks) {
    if (!b.isDraft) continue;
    const day = format(new Date(b.startTime), "yyyy-MM-dd");
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  return [...counts.entries()].sort(([a], [b]) => a.localeCompare(b));
}
