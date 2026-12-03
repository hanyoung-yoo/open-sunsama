import { Ban, Clock } from "lucide-react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  ToastAction,
} from "@/components/ui";
import { closeReasonPrompt, useReasonPrompt, type ReasonPrompt } from "@/lib/reason-prompt";
import { useAddReason, useUndoWontDo, useWontDoTask } from "@/hooks/useMetacognition";
import { toast } from "@/hooks/use-toast";
import { ReasonPicker } from "./reason-picker";

/**
 * The one-tap "why?" sheet, mounted once in the app shell.
 * - wont_do: closes the task as won't-do with the tapped chip; "사유 없이"
 *   closes it without one.
 * - late: records why a finished task ran over; dismissing records nothing.
 */
export function ReasonSheet() {
  const prompt = useReasonPrompt();
  return (
    <Dialog open={!!prompt} onOpenChange={(open) => !open && closeReasonPrompt()}>
      {prompt && <ReasonSheetBody prompt={prompt} />}
    </Dialog>
  );
}

function ReasonSheetBody({ prompt }: { prompt: ReasonPrompt }) {
  const wontDo = useWontDoTask();
  const undo = useUndoWontDo();
  const addReason = useAddReason();
  const busy = wontDo.isPending || addReason.isPending;

  const finishWontDo = (chip?: string) => {
    wontDo.mutate(
      { taskId: prompt.taskId, reason: chip ? { chips: [chip] } : undefined },
      {
        onSuccess: () => {
          closeReasonPrompt();
          toast({
            title: "Won't do로 정리했어요",
            description: chip ? `"${prompt.title}" · #${chip}` : `"${prompt.title}"`,
            action: (
              <ToastAction altText="되돌리기" onClick={() => undo.mutate(prompt.taskId)}>
                되돌리기
              </ToastAction>
            ),
          });
        },
      }
    );
  };

  const recordLate = (chip: string) => {
    addReason.mutate(
      { taskId: prompt.taskId, kind: "late", reason: { chips: [chip] } },
      {
        onSuccess: () => {
          closeReasonPrompt();
          toast({ title: "사유를 기록했어요", description: `#${chip}` });
        },
      }
    );
  };

  const isWontDo = prompt.kind === "wont_do";
  return (
    <DialogContent className="max-w-md" data-testid="reason-sheet">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2 text-sm">
          {isWontDo ? <Ban className="h-4 w-4" /> : <Clock className="h-4 w-4" />}
          {isWontDo ? "하지 않기로 할까요?" : "예상보다 늦어졌어요"}
        </DialogTitle>
        <DialogDescription className="truncate">
          {prompt.title}
          {prompt.detail ? ` · ${prompt.detail}` : ""}
        </DialogDescription>
      </DialogHeader>
      <p className="text-xs text-muted-foreground">
        {isWontDo ? "이유를 한 번 눌러 기록하세요." : "왜 늦어졌는지 한 번 눌러 기록하세요."}
      </p>
      <ReasonPicker disabled={busy} onPick={isWontDo ? finishWontDo : recordLate} />
      <div className="flex justify-end gap-2 pt-1">
        {isWontDo ? (
          <>
            <Button variant="ghost" size="sm" onClick={closeReasonPrompt} disabled={busy}>
              취소
            </Button>
            <Button variant="outline" size="sm" onClick={() => finishWontDo()} disabled={busy}>
              사유 없이 Won't do
            </Button>
          </>
        ) : (
          <Button variant="ghost" size="sm" onClick={closeReasonPrompt} disabled={busy}>
            건너뛰기
          </Button>
        )}
      </div>
    </DialogContent>
  );
}
