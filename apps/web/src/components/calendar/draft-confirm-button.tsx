import * as React from "react";
import { Check } from "lucide-react";
import { useConfirmDraft } from "@/hooks/useMetacognition";
import { cn } from "@/lib/utils";

/** Keeps a press on the button from reaching the block: no drag, no sheet. */
const stop = (e: React.SyntheticEvent) => e.stopPropagation();

/**
 * ✓ in a draft block's top-right corner: confirms that one draft. Sits
 * on top of the block's drag and resize handles, so it swallows every
 * press itself.
 *
 * `touch` gives it a finger-sized target (mobile views).
 */
export function DraftConfirmButton({
  blockId,
  touch = false,
  className,
}: {
  blockId: string;
  touch?: boolean;
  className?: string;
}) {
  const confirm = useConfirmDraft();
  return (
    <button
      type="button"
      aria-label="초안 확정"
      title="초안 확정"
      disabled={confirm.isPending}
      onPointerDown={stop}
      onMouseDown={stop}
      onTouchStart={stop}
      onTouchEnd={stop}
      onKeyDown={stop}
      onContextMenu={stop}
      onClick={(e) => {
        e.stopPropagation();
        e.preventDefault();
        confirm.mutate(blockId);
      }}
      className={cn(
        "absolute right-0 top-0 z-30 flex items-center justify-center rounded-sm bg-white text-emerald-700 shadow-sm ring-1 ring-black/10 hover:bg-emerald-50 disabled:opacity-60",
        touch ? "h-7 w-7" : "h-4 w-4",
        className
      )}
    >
      <Check className={touch ? "h-4 w-4" : "h-3 w-3"} strokeWidth={3} />
    </button>
  );
}
