import * as React from "react";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Separator,
  Switch,
  Skeleton,
} from "@/components/ui";
import { toast } from "@/hooks/use-toast";
import { TaskReminderDialog, EmailNotificationsDialog } from "@/components/settings";
import {
  useNotificationPreferences,
  useUpdateNotificationPreferences,
  requestNotificationPermission,
  getNotificationPermissionStatus,
} from "@/hooks/useNotificationPreferences";

/** Get task reminders status text */
function getTaskReminderStatus(preferences: { taskRemindersEnabled: boolean; reminderTiming: number } | undefined) {
  if (!preferences) return "";
  if (!preferences.taskRemindersEnabled) return "꺼짐";
  const timing = preferences.reminderTiming;
  if (timing === 60) return "1시간 전";
  if (timing === 120) return "2시간 전";
  return `${timing}분 전`;
}

/** Get email status text */
function getEmailStatus(preferences: { emailNotificationsEnabled: boolean; dailySummaryEnabled: boolean } | undefined) {
  if (!preferences) return "";
  if (!preferences.emailNotificationsEnabled) return "꺼짐";
  if (preferences.dailySummaryEnabled) return "일일 요약";
  return "켜짐";
}

/**
 * Notification settings component for managing notification preferences
 */
export function NotificationSettings() {
  const { data: preferences, isLoading, error } = useNotificationPreferences();
  const updatePreferences = useUpdateNotificationPreferences();
  const [taskReminderDialogOpen, setTaskReminderDialogOpen] = React.useState(false);
  const [emailDialogOpen, setEmailDialogOpen] = React.useState(false);
  const [pushLoading, setPushLoading] = React.useState(false);
  const permissionStatus = React.useMemo(() => getNotificationPermissionStatus(), []);

  const handleTaskReminderSave = async (taskRemindersEnabled: boolean, reminderTiming: number) => {
    await updatePreferences.mutateAsync({ taskRemindersEnabled, reminderTiming });
    toast({ title: "할 일 알림을 저장했어요", description: "할 일 알림 설정을 저장했어요." });
  };

  const handleEmailSave = async (emailNotificationsEnabled: boolean, dailySummaryEnabled: boolean) => {
    await updatePreferences.mutateAsync({ emailNotificationsEnabled, dailySummaryEnabled });
    toast({ title: "이메일 알림을 저장했어요", description: "이메일 알림 설정을 저장했어요." });
  };

  const handlePushToggle = async () => {
    if (!permissionStatus.supported) {
      toast({ variant: "destructive", title: "지원하지 않아요", description: "이 브라우저는 브라우저 알림을 지원하지 않아요." });
      return;
    }
    const currentEnabled = preferences?.pushNotificationsEnabled ?? false;
    setPushLoading(true);
    try {
      if (!currentEnabled) {
        const permission = await requestNotificationPermission();
        if (permission === "granted") {
          await updatePreferences.mutateAsync({ pushNotificationsEnabled: true });
          toast({ title: "브라우저 알림을 켰어요", description: "이제 브라우저 알림을 받아요." });
        } else if (permission === "denied") {
          toast({ variant: "destructive", title: "권한이 거부됐어요", description: "브라우저 설정에서 알림을 허용해 주세요." });
        }
      } else {
        await updatePreferences.mutateAsync({ pushNotificationsEnabled: false });
        toast({ title: "브라우저 알림을 껐어요", description: "더 이상 브라우저 알림을 받지 않아요." });
      }
    } finally {
      setPushLoading(false);
    }
  };

  if (error) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>알림</CardTitle>
          <CardDescription>알림 받는 방법을 설정하세요</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="text-center py-4">
            <p className="text-destructive text-[13px]">알림 설정을 불러오지 못했어요</p>
            <p className="text-xs text-muted-foreground mt-1">
              {error instanceof Error ? error.message : "알 수 없는 오류"}
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>알림</CardTitle>
          <CardDescription>알림 받는 방법을 설정하세요</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {/* Task Reminders */}
            <div className="flex items-center justify-between gap-4">
              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-medium">할 일 알림</p>
                <p className="text-xs text-muted-foreground">예정된 할 일 전에 알려드려요</p>
                {isLoading ? (
                  <Skeleton className="h-3 w-20 mt-1" />
                ) : (
                  <p className="text-[10px] text-muted-foreground mt-0.5">상태: {getTaskReminderStatus(preferences)}</p>
                )}
              </div>
              <Button variant="outline" size="sm" onClick={() => setTaskReminderDialogOpen(true)} disabled={isLoading}>
                설정
              </Button>
            </div>
            <Separator />
            {/* Email Notifications */}
            <div className="flex items-center justify-between gap-4">
              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-medium">이메일 알림</p>
                <p className="text-xs text-muted-foreground">일일 요약 이메일 받기</p>
                {isLoading ? (
                  <Skeleton className="h-3 w-16 mt-1" />
                ) : (
                  <p className="text-[10px] text-muted-foreground mt-0.5">상태: {getEmailStatus(preferences)}</p>
                )}
              </div>
              <Button variant="outline" size="sm" onClick={() => setEmailDialogOpen(true)} disabled={isLoading}>
                설정
              </Button>
            </div>
            <Separator />
            {/* Browser Notifications */}
            <div className="flex items-center justify-between gap-4">
              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-medium">브라우저 알림</p>
                <p className="text-xs text-muted-foreground">브라우저에서 알림 받기</p>
                {!permissionStatus.supported && (
                  <p className="text-[10px] text-yellow-600 dark:text-yellow-500 mt-0.5">이 브라우저는 알림을 지원하지 않아요</p>
                )}
                {permissionStatus.supported && permissionStatus.permission === "denied" && (
                  <p className="text-[10px] text-yellow-600 dark:text-yellow-500 mt-0.5">브라우저 설정에서 알림이 차단돼 있어요</p>
                )}
              </div>
              {isLoading ? (
                <Skeleton className="h-5 w-9" />
              ) : (
                <Switch
                  checked={preferences?.pushNotificationsEnabled ?? false}
                  onCheckedChange={handlePushToggle}
                  disabled={pushLoading || !permissionStatus.supported || permissionStatus.permission === "denied"}
                />
              )}
            </div>
          </div>
        </CardContent>
      </Card>
      <TaskReminderDialog
        open={taskReminderDialogOpen}
        onOpenChange={setTaskReminderDialogOpen}
        taskRemindersEnabled={preferences?.taskRemindersEnabled ?? true}
        reminderTiming={preferences?.reminderTiming ?? 15}
        onSave={handleTaskReminderSave}
        isLoading={isLoading}
      />
      <EmailNotificationsDialog
        open={emailDialogOpen}
        onOpenChange={setEmailDialogOpen}
        emailNotificationsEnabled={preferences?.emailNotificationsEnabled ?? false}
        dailySummaryEnabled={preferences?.dailySummaryEnabled ?? false}
        onSave={handleEmailSave}
        isLoading={isLoading}
      />
    </>
  );
}

export default NotificationSettings;
