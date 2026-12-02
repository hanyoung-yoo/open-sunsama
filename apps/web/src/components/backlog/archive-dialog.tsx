import { ArchiveRestore } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { useTasks, useUpdateTask } from "@/hooks/useTasks";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui";

/** Tasks archived by hand or by auto-archive, with a one-click restore. */
export function ArchiveDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { data: tasks = [] } = useTasks({ archived: "true", limit: 200 });
  const update = useUpdateTask();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Archive</DialogTitle>
          <DialogDescription>
            Unfinished backlog tasks untouched for a while end up here. Restore one to bring it back.
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-80 space-y-1 overflow-y-auto" data-testid="archive-list">
          {tasks.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Nothing archived</p>
          ) : (
            tasks.map((t) => (
              <div key={t.id} className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-accent">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">{t.title}</p>
                  {t.archivedAt && (
                    <p className="text-[11px] text-muted-foreground">
                      Archived {formatDistanceToNow(new Date(t.archivedAt), { addSuffix: true })}
                    </p>
                  )}
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => update.mutate({ id: t.id, data: { archivedAt: null } })}
                >
                  <ArchiveRestore className="mr-1 h-3.5 w-3.5" />
                  Restore
                </Button>
              </div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
