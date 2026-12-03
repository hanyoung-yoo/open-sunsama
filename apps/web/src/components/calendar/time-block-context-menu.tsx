import * as React from "react";
import { Pencil, Eye, Unlink, Trash2, Check, Timer } from "lucide-react";
import { useFiveMinute } from "@/hooks/useFiveMinute";
import { useConfirmDraft } from "@/hooks/useMetacognition";
import type { TimeBlock } from "@open-sunsama/types";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuTrigger,
} from "@/components/ui";
import { useDeleteTimeBlock, useUpdateTimeBlock } from "@/hooks";
import { toast } from "@/hooks/use-toast";

interface TimeBlockContextMenuProps {
  timeBlock: TimeBlock;
  children: React.ReactNode;
  onEdit?: () => void;
  onEditBlock?: () => void;
  onViewTask?: (taskId: string) => void;
}

export function TimeBlockContextMenu({
  timeBlock,
  children,
  onEdit,
  onEditBlock,
  onViewTask,
}: TimeBlockContextMenuProps) {
  const deleteTimeBlock = useDeleteTimeBlock();
  const updateTimeBlock = useUpdateTimeBlock();
  const confirmDraft = useConfirmDraft();
  const fiveMinute = useFiveMinute();

  const hasLinkedTask = timeBlock.taskId !== null;

  const handleEdit = () => {
    onEdit?.();
  };

  const handleEditBlock = () => {
    onEditBlock?.();
  };

  const handleViewTask = () => {
    if (timeBlock.taskId) {
      onViewTask?.(timeBlock.taskId);
    }
  };

  const handleUnlinkTask = async () => {
    if (!timeBlock.taskId) return;

    await updateTimeBlock.mutateAsync({
      id: timeBlock.id,
      data: { taskId: null },
    });

    toast({
      title: "할 일 연결을 해제했어요",
      description: `"${timeBlock.title}"은(는) 더 이상 할 일과 연결되지 않아요.`,
    });
  };

  const handleDelete = async () => {
    const deletedBlock = timeBlock;

    await deleteTimeBlock.mutateAsync(timeBlock.id);

    toast({
      title: "타임블록을 삭제했어요",
      description: `"${deletedBlock.title}"을(를) 캘린더에서 삭제했어요.`,
    });
  };

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent className="w-48">
        {timeBlock.isDraft && (
          <>
            <ContextMenuItem onClick={() => confirmDraft.mutate(timeBlock.id)}>
              <Check className="mr-2 h-4 w-4" />
              초안 확정
            </ContextMenuItem>
            <ContextMenuSeparator />
          </>
        )}
        {hasLinkedTask && !timeBlock.isDraft && (
          <ContextMenuItem
            onClick={() =>
              void fiveMinute.start({ id: timeBlock.taskId!, title: timeBlock.title })
            }
          >
            <Timer className="mr-2 h-4 w-4" />
            5분만 시작
          </ContextMenuItem>
        )}
        {/* 할 일 열기 - for linked blocks, or Edit for standalone */}
        <ContextMenuItem onClick={hasLinkedTask ? handleViewTask : handleEdit}>
          {hasLinkedTask ? (
            <>
              <Eye className="mr-2 h-4 w-4" />
              할 일 열기
            </>
          ) : (
            <>
              <Pencil className="mr-2 h-4 w-4" />
              수정
            </>
          )}
          <ContextMenuShortcut>Enter</ContextMenuShortcut>
        </ContextMenuItem>

        {/* 타임블록 수정 - only show for linked blocks (standalone uses Edit above) */}
        {hasLinkedTask && (
          <ContextMenuItem onClick={handleEditBlock}>
            <Pencil className="mr-2 h-4 w-4" />
            타임블록 수정
          </ContextMenuItem>
        )}

        <ContextMenuSeparator />

        {/* 할 일 연결 해제 - only show if time block has a linked task */}
        {hasLinkedTask && (
          <>
            <ContextMenuItem onClick={handleUnlinkTask}>
              <Unlink className="mr-2 h-4 w-4" />
              할 일 연결 해제
            </ContextMenuItem>
            <ContextMenuSeparator />
          </>
        )}

        {/* Delete Time Block */}
        <ContextMenuItem
          onClick={handleDelete}
          className="text-destructive focus:text-destructive focus:bg-destructive/10"
        >
          <Trash2 className="mr-2 h-4 w-4" />
          삭제
          <ContextMenuShortcut>⌫</ContextMenuShortcut>
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}
