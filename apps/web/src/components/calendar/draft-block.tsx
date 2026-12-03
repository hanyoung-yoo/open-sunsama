import { format } from "date-fns";
import type { TimeBlock } from "@open-sunsama/types";

/** Shared look for draft (proposed, not yet confirmed) time blocks. */
export const DRAFT_LABEL = "초안";

/** Dashed outline and see-through fill: a plan that isn't real yet. */
export const DRAFT_BLOCK_CLASS = "border-2 border-dashed opacity-60";

export function DraftTag() {
  return (
    <span className="mr-1 inline-block rounded-sm bg-foreground/10 px-1 align-[1px] text-[9px] font-semibold leading-3 text-foreground">
      {DRAFT_LABEL}
    </span>
  );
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
