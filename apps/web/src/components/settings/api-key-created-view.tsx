import * as React from "react";
import { Copy, Check, AlertTriangle, Key } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Button,
  Input,
  Label,
} from "@/components/ui";
import { cn } from "@/lib/utils";
import { toast } from "@/hooks/use-toast";
import type { CreateApiKeyResponse } from "@open-sunsama/types";

interface ApiKeyCreatedViewProps {
  open: boolean;
  createdKey: CreateApiKeyResponse;
  onClose: () => void;
}

export function ApiKeyCreatedView({
  open,
  createdKey,
  onClose,
}: ApiKeyCreatedViewProps) {
  const [copied, setCopied] = React.useState(false);

  const handleCopyKey = async () => {
    try {
      await navigator.clipboard.writeText(createdKey.key);
      setCopied(true);
      toast({
        title: "복사했어요!",
        description: "API 키를 클립보드에 복사했어요",
      });
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({
        variant: "destructive",
        title: "복사에 실패했어요",
        description: "클립보드에 복사할 수 없어요",
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-green-500/10">
              <Key className="h-5 w-5 text-green-500" />
            </div>
            <div>
              <DialogTitle>API 키를 만들었어요</DialogTitle>
              <DialogDescription>
                {createdKey.apiKey.name}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="rounded-lg border border-yellow-500/20 bg-yellow-500/5 p-3">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 text-yellow-500" />
              <div>
                <p className="text-sm font-medium text-yellow-500">
                  지금 API 키를 복사하세요
                </p>
                <p className="text-xs text-yellow-500/80">
                  이 키는 지금만 볼 수 있어요. 안전한 곳에 보관하세요. 나중에는 다시 확인할 수 없어요.
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <Label>내 API 키</Label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Input
                  value={createdKey.key}
                  readOnly
                  className="font-mono text-sm pr-10"
                />
              </div>
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={handleCopyKey}
                className={cn(
                  "shrink-0",
                  copied && "border-green-500 text-green-500"
                )}
              >
                {copied ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
                <span className="sr-only">복사</span>
              </Button>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button onClick={onClose}>완료</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
