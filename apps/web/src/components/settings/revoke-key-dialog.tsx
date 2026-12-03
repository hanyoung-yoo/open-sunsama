import { AlertTriangle, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Button,
} from "@/components/ui";
import type { ApiKey } from "@open-sunsama/types";

interface RevokeKeyDialogProps {
  apiKey: ApiKey | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  isLoading?: boolean;
}

/**
 * Confirmation dialog for revoking an API key
 * Emphasizes the permanent nature of the action
 */
export function RevokeKeyDialog({
  apiKey,
  open,
  onOpenChange,
  onConfirm,
  isLoading = false,
}: RevokeKeyDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-destructive/10">
              <AlertTriangle className="h-5 w-5 text-destructive" />
            </div>
            <div>
              <DialogTitle>API 키 폐기</DialogTitle>
              <DialogDescription>
                되돌릴 수 없어요
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <p className="text-sm text-muted-foreground">
            이 API 키를 폐기할까요? 이 키를 쓰는 앱과 서비스는 즉시 접근할 수 없게 돼요.
          </p>

          {apiKey && (
            <div className="rounded-lg border bg-muted/50 p-3">
              <p className="font-medium">{apiKey.name}</p>
              <code className="text-xs text-muted-foreground">
                {apiKey.keyPrefix}...
              </code>
            </div>
          )}

          <div className="rounded-lg border border-destructive/20 bg-destructive/5 p-3">
            <p className="text-sm font-medium text-destructive">
              주의: 되돌릴 수 없어요
            </p>
            <p className="text-xs text-destructive/80">
              폐기한 키는 다시 활성화할 수 없어요. 새 키를 만들고 이 키를 쓰던 앱을 모두 업데이트해야 해요.
            </p>
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isLoading}
          >
            취소
          </Button>
          <Button
            variant="destructive"
            onClick={onConfirm}
            disabled={isLoading}
          >
            {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            키 폐기
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
