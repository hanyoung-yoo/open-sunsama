import * as React from "react";
import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

interface EmailNotificationsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  emailNotificationsEnabled: boolean;
  dailySummaryEnabled: boolean;
  onSave: (emailNotificationsEnabled: boolean, dailySummaryEnabled: boolean) => Promise<void>;
  isLoading?: boolean;
}

export function EmailNotificationsDialog({
  open,
  onOpenChange,
  emailNotificationsEnabled,
  dailySummaryEnabled,
  onSave,
  isLoading = false,
}: EmailNotificationsDialogProps) {
  const [emailEnabled, setEmailEnabled] = React.useState(emailNotificationsEnabled);
  const [dailySummary, setDailySummary] = React.useState(dailySummaryEnabled);
  const [isSaving, setIsSaving] = React.useState(false);

  // Reset state when dialog opens
  React.useEffect(() => {
    if (open) {
      setEmailEnabled(emailNotificationsEnabled);
      setDailySummary(dailySummaryEnabled);
    }
  }, [open, emailNotificationsEnabled, dailySummaryEnabled]);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await onSave(emailEnabled, dailySummary);
      onOpenChange(false);
    } finally {
      setIsSaving(false);
    }
  };

  const hasChanges =
    emailEnabled !== emailNotificationsEnabled ||
    dailySummary !== dailySummaryEnabled;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>이메일 알림</DialogTitle>
          <DialogDescription>
            받고 싶은 이메일 알림을 설정하세요.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-4">
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label htmlFor="email-notifications-enabled">
                이메일 알림 사용
              </Label>
              <p className="text-sm text-muted-foreground">
                중요한 소식을 이메일로 받아요
              </p>
            </div>
            <Switch
              id="email-notifications-enabled"
              checked={emailEnabled}
              onCheckedChange={setEmailEnabled}
              disabled={isLoading || isSaving}
            />
          </div>

          {emailEnabled && (
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label htmlFor="daily-summary-enabled">일일 요약</Label>
                <p className="text-sm text-muted-foreground">
                  할 일과 일정을 매일 요약해서 받아요
                </p>
              </div>
              <Switch
                id="daily-summary-enabled"
                checked={dailySummary}
                onCheckedChange={setDailySummary}
                disabled={isLoading || isSaving}
              />
            </div>
          )}

          {!emailEnabled && (
            <p className="text-sm text-muted-foreground italic">
              이메일 알림을 켜면 추가 옵션을 설정할 수 있어요.
            </p>
          )}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isSaving}
          >
            취소
          </Button>
          <Button onClick={handleSave} disabled={isSaving || !hasChanges}>
            {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            변경 사항 저장
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
