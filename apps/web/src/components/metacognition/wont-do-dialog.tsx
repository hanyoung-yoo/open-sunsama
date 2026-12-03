import { RotateCcw } from "lucide-react";
import { format } from "date-fns";
import { ko } from "date-fns/locale";
import { useTasks } from "@/hooks/useTasks";
import { useUndoWontDo } from "@/hooks/useMetacognition";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui";

/** Tasks closed as won't-do, newest first, each with a one-click reopen. */
export function WontDoDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { data: tasks = [] } = useTasks({ wontDo: "true", archived: "all", limit: 200 });
  const undo = useUndoWontDo();
  const sorted = [...tasks].sort(
    (a, b) => new Date(b.wontDoAt ?? 0).getTime() - new Date(a.wontDoAt ?? 0).getTime()
  );
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Won't do</DialogTitle>
          <DialogDescription>
            하지 않기로 정리한 할 일이에요. 되돌리면 원래 날짜로 돌아가요.
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-80 space-y-1 overflow-y-auto" data-testid="wont-do-list">
          {sorted.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Won't do로 정리한 할 일이 없어요</p>
          ) : (
            sorted.map((t) => (
              <div key={t.id} className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-accent">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-muted-foreground line-through">{t.title}</p>
                  {t.wontDoAt && (
                    <p className="text-[11px] text-muted-foreground">
                      {format(new Date(t.wontDoAt), "M월 d일 (EEE)", { locale: ko })}
                    </p>
                  )}
                </div>
                <Button variant="ghost" size="sm" onClick={() => undo.mutate(t.id)} disabled={undo.isPending}>
                  <RotateCcw className="mr-1 h-3.5 w-3.5" />
                  되돌리기
                </Button>
              </div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
