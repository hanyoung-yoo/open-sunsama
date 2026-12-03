import * as React from "react";
import type { TimeBlock } from "@open-sunsama/types";
import { useCreateTimeBlock, useDeleteTimeBlock } from "@/hooks";
import { useConfirmDraft } from "@/hooks/useMetacognition";
import { toast } from "@/hooks/use-toast";
import {
  ACTION_BAR_HEIGHT,
  duplicateStartMinutes,
  nextSelection,
  type SelectionEvent,
} from "@/lib/block-edit";
import { atDayMinutes } from "@/lib/calendar-drag";
import { cn } from "@/lib/utils";

/**
 * Marks the selection's own parts (the block, its handles, the action
 * bar): a touch on them keeps the block selected.
 */
export const KEEP_SELECTION_ATTR = "data-block-edit-keep";

/** ms in which a click that only cleared a selection is ignored. */
const SWALLOW_TAP_MS = 600;

/** Lifted look of the selected block: a spring-ish 150ms rise. */
export const SELECTED_BLOCK_CLASS = cn(
  "z-40 scale-[1.02] shadow-lg touch-none",
  "duration-150 ease-[cubic-bezier(0.34,1.56,0.64,1)]",
  "motion-reduce:scale-100 motion-reduce:transition-none"
);

/**
 * The selected block of the mobile calendar, shared by the 1-day and the
 * 3-day / week views. Any touch that starts outside the selection clears
 * it; one that starts in the timeline also swallows the tap it ends in,
 * so tapping another block or an empty slot only deselects.
 */
export function useBlockSelection() {
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const selectedRef = React.useRef(selectedId);
  selectedRef.current = selectedId;
  const swallowTapUntilRef = React.useRef(0);

  React.useEffect(() => {
    if (!selectedId) return;
    const onTouchStart = (e: TouchEvent) => {
      const target = e.target instanceof Element ? e.target : null;
      if (target?.closest(`[${KEEP_SELECTION_ATTR}]`)) return;
      if (target?.closest("[data-mobile-timeline], [data-mobile-columns]")) {
        swallowTapUntilRef.current = Date.now() + SWALLOW_TAP_MS;
      }
      setSelectedId(null);
    };
    document.addEventListener("touchstart", onTouchStart, {
      capture: true,
      passive: true,
    });
    return () =>
      document.removeEventListener("touchstart", onTouchStart, {
        capture: true,
      });
  }, [selectedId]);

  /** Applies `event`; returns the block whose detail sheet should open. */
  const dispatch = React.useCallback((event: SelectionEvent) => {
    const result = nextSelection(selectedRef.current, event);
    selectedRef.current = result.selectedId;
    setSelectedId(result.selectedId);
    return result.openDetail;
  }, []);

  /** True for the tap that ends a touch which only cleared a selection. */
  const tapSwallowed = React.useCallback(
    () => Date.now() < swallowTapUntilRef.current,
    []
  );

  return { selectedId, dispatch, tapSwallowed };
}

function minutesOfDay(d: Date): number {
  return d.getHours() * 60 + d.getMinutes();
}

/** What the action bar does to a block. */
export function useBlockActions() {
  const createTimeBlock = useCreateTimeBlock();
  const deleteTimeBlock = useDeleteTimeBlock();
  const confirmDraft = useConfirmDraft();

  /**
   * A copy as long as `block`, in the first free time after it on the
   * same day: a draft stays a draft, a confirmed block is created (and
   * mirrored) like any new one.
   */
  const duplicate = React.useCallback(
    (block: TimeBlock, dayBlocks: TimeBlock[]) => {
      const start = new Date(block.startTime);
      const end = new Date(block.endTime);
      const startMin = duplicateStartMinutes(
        { startMin: minutesOfDay(start), endMin: minutesOfDay(start) + (end.getTime() - start.getTime()) / 60000 },
        dayBlocks
          .filter((b) => b.id !== block.id)
          .map((b) => {
            const s = new Date(b.startTime);
            const e = new Date(b.endTime);
            return {
              startMin: minutesOfDay(s),
              endMin: minutesOfDay(s) + (e.getTime() - s.getTime()) / 60000,
            };
          })
      );
      if (startMin === null) {
        toast({ title: "그날 뒤쪽에 복제할 빈 시간이 없어요" });
        return;
      }
      const copyStart = atDayMinutes(start, startMin);
      createTimeBlock.mutate({
        title: block.title,
        startTime: copyStart,
        endTime: new Date(copyStart.getTime() + (end.getTime() - start.getTime())),
        ...(block.taskId ? { taskId: block.taskId } : {}),
        ...(block.color ? { color: block.color } : {}),
        ...(block.notes ? { notes: block.notes } : {}),
        isDraft: !!block.isDraft,
      });
    },
    [createTimeBlock]
  );

  return {
    duplicate,
    remove: (block: TimeBlock) => deleteTimeBlock.mutate(block.id),
    confirm: (block: TimeBlock) => confirmDraft.mutate(block.id),
  };
}

interface ActionBarProps {
  block: TimeBlock;
  /** px from the top of the positioned timeline content. */
  top: number;
  onConfirm: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onDetail: () => void;
  /** Set where the column is too narrow for handles: resize in the day view. */
  onResizeInDayView?: () => void;
}

/**
 * The floating bar over a selected block, Apple Calendar style:
 * `확정 · 복제 · 삭제 · 상세` for a draft, `복제 · 삭제 · 상세` for a
 * confirmed block. Delete asks first, with the detail sheet's words.
 */
export function BlockActionBar({
  block,
  top,
  onConfirm,
  onDuplicate,
  onDelete,
  onDetail,
  onResizeInDayView,
}: ActionBarProps) {
  const [confirmingDelete, setConfirmingDelete] = React.useState(false);
  const actions: { label: string; onClick: () => void; destructive?: boolean }[] =
    confirmingDelete
      ? [
          { label: "예", onClick: onDelete, destructive: true },
          { label: "아니요", onClick: () => setConfirmingDelete(false) },
        ]
      : [
          ...(block.isDraft ? [{ label: "확정", onClick: onConfirm }] : []),
          { label: "복제", onClick: onDuplicate },
          {
            label: "삭제",
            onClick: () => setConfirmingDelete(true),
            destructive: true,
          },
          ...(onResizeInDayView
            ? [{ label: "길이", onClick: onResizeInDayView }]
            : []),
          { label: "상세", onClick: onDetail },
        ];

  return (
    <div
      {...{ [KEEP_SELECTION_ATTR]: "" }}
      role="toolbar"
      aria-label={`${block.title} 편집`}
      className={cn(
        "absolute left-1/2 z-50 flex -translate-x-1/2 items-center overflow-hidden whitespace-nowrap rounded-xl",
        "bg-foreground/90 text-[13px] font-medium text-background shadow-xl",
        "animate-in [animation-duration:150ms] motion-reduce:animate-none"
      )}
      style={{ top, height: ACTION_BAR_HEIGHT }}
    >
      {confirmingDelete && (
        <span className="pl-3.5 pr-1 text-background/70">삭제할까요?</span>
      )}
      {actions.map((action, i) => (
        <React.Fragment key={action.label}>
          {i > 0 && <span aria-hidden className="h-4 w-px bg-background/25" />}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              action.onClick();
            }}
            className={cn(
              "h-full px-3.5 active:bg-background/15",
              action.destructive && "text-red-400"
            )}
          >
            {action.label}
          </button>
        </React.Fragment>
      ))}
    </div>
  );
}
