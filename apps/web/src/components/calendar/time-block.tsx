import * as React from "react";
import { format, differenceInMinutes } from "date-fns";
import type { TimeBlock as TimeBlockType } from "@open-sunsama/types";
import { cn } from "@/lib/utils";
import {
  calculateYFromTime,
} from "@/hooks/useCalendarDnd";
import { useHourHeight } from "@/hooks/calendar-zoom";
import { useClock } from "@/hooks/useClock";
import { blockProgress, formatMinutesKo } from "@/lib/block-progress";
import { TimeBlockContextMenu } from "./time-block-context-menu";
import type { LayoutResult } from "./event-layout";
import { timePattern, timePatternNoPeriod } from "@/lib/time-format";

const COLUMN_GAP_PCT = 1; // gap between side-by-side overlapping items

import { DraftConfirmButton } from "./draft-confirm-button";
import { DRAFT_BLOCK_CLASS, DRAFT_LABEL, DraftTag, REPLAN_LABEL, replanHint } from "./draft-block";
import { blockSurface } from "@/lib/block-color";

interface TimeBlockProps {
  block: TimeBlockType;
  /**
   * Lane assignment from the side-by-side overlap layout. When N items
   * overlap at the same time slot, they split the column into N
   * sub-columns and each item renders in its assigned lane.
   */
  layout?: LayoutResult;
  onClick?: () => void;
  onEditBlock?: () => void;
  onDragStart?: (e: React.MouseEvent) => void;
  onResizeStart?: (e: React.MouseEvent, edge: "top" | "bottom") => void;
  onViewTask?: (taskId: string) => void;
  isSelected?: boolean;
  isDragging?: boolean;
  className?: string;
  /** The other blocks of the day, to link a re-plan draft to the block it moves. */
  dayBlocks?: TimeBlockType[];
  /** Mobile edit mode: the action bar confirms, and a handle takes the ✓'s corner. */
  hideDraftConfirm?: boolean;
}

/**
 * Convert hex color to rgba string
 */
function hexToRgba(hex: string, alpha: number): string {
  // Remove # if present
  const cleanHex = hex.replace("#", "");
  
  // Parse hex values
  const r = parseInt(cleanHex.substring(0, 2), 16);
  const g = parseInt(cleanHex.substring(2, 4), 16);
  const b = parseInt(cleanHex.substring(4, 6), 16);
  
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Hover text for a block: its title, then when it runs. */
export function blockTooltip(title: string, start: Date, end: Date): string {
  return `${title}\n${format(start, timePattern())} – ${format(end, timePattern())}`;
}

/**
 * Get color classes based on task status or custom color
 * Returns semi-transparent backgrounds for a clean Sunsama-like look
 */
function getBlockColors(block: TimeBlockType): {
  bg: string;
  border: string;
  text: string;
  textMuted: string;
} {
  const surface = blockSurface(block);
  return {
    bg: surface.backgroundColor,
    border: surface.borderColor,
    text: "inherit", // Use foreground color
    textMuted: "inherit", // Use muted-foreground via class
  };
}

/**
 * TimeBlock component for displaying scheduled time blocks on the timeline
 */
export function TimeBlock({
  block,
  layout = { lane: 0, columnCount: 1 },
  onClick,
  onEditBlock,
  onDragStart,
  onResizeStart,
  onViewTask,
  isSelected = false,
  isDragging = false,
  className,
  dayBlocks,
  hideDraftConfirm = false,
}: TimeBlockProps) {
  const hourHeight = useHourHeight();
  const startTime = new Date(block.startTime);
  const endTime = new Date(block.endTime);

  // Calculate position and size
  const top = calculateYFromTime(startTime, hourHeight);
  const durationMins = differenceInMinutes(endTime, startTime);
  const height = (durationMins / 60) * hourHeight;

  // Get colors
  const colors = getBlockColors(block);

  // Determine if block is too short to show full content
  const isCompact = height < 48;

  // Re-plan: a draft marks where a block moves; the block shows it is leaving.
  const replacedBy = !block.isDraft && dayBlocks?.some((b) => b.isDraft && b.replacesBlockId === block.id);
  const moveHint = block.isDraft ? replanHint(block, dayBlocks ?? []) : null;

  // The block happening now shows how much of it is gone and what is left.
  const clock = useClock();
  const progress = block.isDraft ? null : blockProgress(startTime, endTime, clock);

  const handleMouseDown = (e: React.MouseEvent) => {
    // Don't start drag if clicking on resize handles
    if ((e.target as HTMLElement).dataset.resize) {
      return;
    }
    onDragStart?.(e);
  };

  const handleTopResize = (e: React.MouseEvent) => {
    e.stopPropagation();
    onResizeStart?.(e, "top");
  };

  const handleBottomResize = (e: React.MouseEvent) => {
    e.stopPropagation();
    onResizeStart?.(e, "bottom");
  };

  return (
    <TimeBlockContextMenu
      timeBlock={block}
      onEdit={onClick}
      onEditBlock={onEditBlock}
      onViewTask={onViewTask}
    >
      <div
        data-time-block
        data-draft={block.isDraft ? "true" : undefined}
        className={cn(
          "absolute z-10 my-0.5 rounded-md border-l-[3px] transition-all select-none",
          "hover:brightness-95 hover:z-20",
          block.isDraft && DRAFT_BLOCK_CLASS,
          replacedBy && "opacity-50",
          isSelected && "ring-2 ring-primary ring-offset-1",
          isDragging && "opacity-50 cursor-grabbing",
          !isDragging && "cursor-grab",
          className
        )}
        style={{
          top: `${top}px`,
          height: `${Math.max(height - 4, 20)}px`, // Account for margin
          // Side-by-side overlap: column split into layout.columnCount
          // lanes, item lives in lane N. 4px gutter on the leftmost
          // lane preserves the previous `left-1 right-1` look when no
          // overlap is happening.
          left: `calc(${(100 / layout.columnCount) * layout.lane}% + ${layout.lane === 0 ? "4px" : "1px"})`,
          width: `calc(${100 / layout.columnCount - COLUMN_GAP_PCT}% - ${layout.lane === 0 ? "4px" : "1px"})`,
          backgroundColor: colors.bg,
          borderColor: colors.border,
        }}
        onClick={onClick}
        onMouseDown={handleMouseDown}
        role="button"
        tabIndex={0}
        aria-label={`${block.isDraft ? "초안 " : ""}타임블록: ${block.title}, ${format(startTime, timePattern())}부터 ${format(endTime, timePattern())}까지${progress ? `, 남은 ${formatMinutesKo(progress.remainingMins)}` : ""}`}
        // Hover tooltip, so the time is readable on short blocks that hide it.
        title={`${block.isDraft ? `${block.replacesBlockId ? REPLAN_LABEL : DRAFT_LABEL} · ` : ""}${blockTooltip(block.title, startTime, endTime)}${moveHint ? `\n${moveHint}` : ""}${replacedBy ? "\n이동 예정 (초안을 확정하면 사라져요)" : ""}`}
      >
        {/* Top resize handle - Larger touch target on mobile */}
        <div
          data-resize="top"
          title="끌어서 시작 시간 변경"
          className={cn(
            "absolute top-0 left-0 right-0 z-20 cursor-ns-resize hover:bg-black/10 rounded-t-sm",
            "h-3 sm:h-2", // Larger on mobile for touch
            "-mt-1 sm:mt-0" // Extend beyond block for easier touch
          )}
          onMouseDown={handleTopResize}
        />

        {progress && (
          <>
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 top-0 rounded-tr-md bg-foreground/[0.07]"
              style={{ height: `${progress.elapsed * 100}%` }}
            />
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 h-0.5 bg-primary"
              style={{ top: `${progress.elapsed * 100}%` }}
            />
          </>
        )}

        {/* Content */}
        <div
          className={cn(
            "relative flex h-full flex-col overflow-hidden px-2",
            isCompact ? "py-0.5" : "py-1"
          )}
        >
          {/* Title - dark text for readability */}
          <p className={cn(
            "truncate font-medium text-foreground",
            isCompact ? "text-xs" : "text-sm",
            block.isDraft && "pr-5"
          )}>
            {block.isDraft && <DraftTag replaces={!!block.replacesBlockId} />}
            <span className={cn(replacedBy && "line-through")}>{block.title}</span>
          </p>

          {/* Time range - muted text, hide if too compact */}
          {!isCompact && (
            <p className="truncate text-xs text-muted-foreground">
              {progress ? (
                <span className="font-medium text-primary">남은 {formatMinutesKo(progress.remainingMins)}</span>
              ) : (
                <>
                  {format(startTime, timePatternNoPeriod())} - {format(endTime, timePattern())}
                </>
              )}
            </p>
          )}
        </div>

        {/* Above the top resize handle; finger-sized below `sm`. */}
        {block.isDraft && !hideDraftConfirm && (
          <DraftConfirmButton
            blockId={block.id}
            className="-right-1 -top-1 h-7 w-7 sm:right-0.5 sm:top-0.5 sm:h-4 sm:w-4"
          />
        )}

        {/* Bottom resize handle - Larger touch target on mobile */}
        <div
          data-resize="bottom"
          title="끌어서 종료 시간 변경"
          className={cn(
            "absolute bottom-0 left-0 right-0 z-20 cursor-ns-resize hover:bg-black/10 rounded-b-sm",
            "h-3 sm:h-2", // Larger on mobile for touch
            "-mb-1 sm:mb-0" // Extend beyond block for easier touch
          )}
          onMouseDown={handleBottomResize}
        />
      </div>
    </TimeBlockContextMenu>
  );
}

/**
 * TimeBlockPreview - Ghost preview shown while dragging
 */
interface TimeBlockPreviewProps {
  title: string;
  startTime: Date;
  endTime: Date;
  top: number;
  height: number;
  color?: string;
}

export function TimeBlockPreview({
  title,
  startTime,
  endTime,
  top,
  height,
  color,
}: TimeBlockPreviewProps) {
  const baseColor = color || "#3B82F6";
  const isCompact = height < 48;

  return (
    <div
      className="absolute left-1 right-1 z-30 my-0.5 rounded-md border-2 border-dashed pointer-events-none"
      style={{
        top: `${top}px`,
        height: `${Math.max(height - 4, 20)}px`,
        borderColor: hexToRgba(baseColor, 0.6),
        backgroundColor: hexToRgba(baseColor, 0.2),
      }}
    >
      {/* A short preview puts title and time on one line, so neither is clipped. */}
      <div
        className={cn(
          "flex h-full overflow-hidden px-2",
          isCompact ? "items-center gap-2 py-0.5" : "flex-col py-1"
        )}
      >
        <p className={cn("truncate font-medium text-foreground", isCompact ? "text-xs" : "text-sm")}>
          {title}
        </p>
        <p className="shrink-0 truncate text-xs text-muted-foreground">
          {format(startTime, timePatternNoPeriod())} - {format(endTime, timePattern())}
        </p>
      </div>
    </div>
  );
}
