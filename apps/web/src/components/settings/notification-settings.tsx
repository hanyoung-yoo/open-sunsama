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
  getNotificationPermissionStatus,
  isPushSupported,
  isPushSubscribed,
  subscribeToPush,
  unsubscribeFromPush,
  fetchPushDeviceCount,
  sendTestPush,
  isIOSDevice,
  isStandalonePwa,
} from "@/hooks/useNotificationPreferences";

type ToggleKey =
  | "taskRemindersEnabled"
  | "taskEndRemindersEnabled"
  | "startNudgesEnabled"
  | "transitionAlertsEnabled"
  | "overrunAlertsEnabled"
  | "staleTaskAlertsEnabled";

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
  const [testLoading, setTestLoading] = React.useState(false);
  const [deviceSubscribed, setDeviceSubscribed] = React.useState(false);
  const [deviceCount, setDeviceCount] = React.useState(0);
  const [permission, setPermission] = React.useState(
    () => getNotificationPermissionStatus().permission
  );
  // iPhones deliver web push only to apps added to the Home Screen.
  const iosNeedsInstall = React.useMemo(() => isIOSDevice() && !isStandalonePwa(), []);
  const pushSupported = React.useMemo(() => isPushSupported(), []);

  const refreshDevice = React.useCallback(async () => {
    setPermission(getNotificationPermissionStatus().permission);
    setDeviceSubscribed(await isPushSubscribed());
    setDeviceCount(await fetchPushDeviceCount());
  }, []);

  React.useEffect(() => {
    void refreshDevice();
  }, [refreshDevice]);

  const handleTaskReminderSave = async (taskRemindersEnabled: boolean, reminderTiming: number) => {
    await updatePreferences.mutateAsync({ taskRemindersEnabled, reminderTiming });
    toast({ title: "할 일 알림을 저장했어요", description: "할 일 알림 설정을 저장했어요." });
  };

  const handleEmailSave = async (emailNotificationsEnabled: boolean, dailySummaryEnabled: boolean) => {
    await updatePreferences.mutateAsync({ emailNotificationsEnabled, dailySummaryEnabled });
    toast({ title: "이메일 알림을 저장했어요", description: "이메일 알림 설정을 저장했어요." });
  };

  // Must call subscribeToPush() before any await: iOS only shows the
  // permission prompt when it is requested inside the user's tap.
  const handleEnablePush = async () => {
    setPushLoading(true);
    try {
      const result = await subscribeToPush();
      if (!result.success) {
        toast({ variant: "destructive", title: "푸시를 켜지 못했어요", description: result.error });
        return;
      }
      await updatePreferences.mutateAsync({ pushNotificationsEnabled: true });
      toast({ title: "푸시 알림을 켰어요", description: "이 기기로 알림을 받아요." });
    } finally {
      await refreshDevice();
      setPushLoading(false);
    }
  };

  const handleDisablePush = async () => {
    setPushLoading(true);
    try {
      const result = await unsubscribeFromPush();
      if (!result.success) {
        toast({ variant: "destructive", title: "푸시를 끄지 못했어요", description: result.error });
        return;
      }
      // The preference is account-wide: turn it off only once no device is left.
      if ((await fetchPushDeviceCount()) === 0) {
        await updatePreferences.mutateAsync({ pushNotificationsEnabled: false });
      }
      toast({ title: "이 기기의 푸시를 껐어요" });
    } finally {
      await refreshDevice();
      setPushLoading(false);
    }
  };

  const handleTestPush = async () => {
    setTestLoading(true);
    try {
      const result = await sendTestPush();
      if (result.success) {
        toast({ title: "테스트 알림을 보냈어요", description: `기기 ${result.sent}대로 보냈어요. 곧 도착해요.` });
      } else {
        toast({ variant: "destructive", title: "테스트 알림을 보내지 못했어요", description: result.error });
      }
    } finally {
      setTestLoading(false);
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
            {/* Push Notifications */}
            <div className="space-y-3">
              <div>
                <p className="text-[13px] font-medium">푸시 알림</p>
                <p className="text-xs text-muted-foreground">이 기기로 할 일 알림 받기</p>
                {iosNeedsInstall ? (
                  <p className="text-[10px] text-yellow-600 dark:text-yellow-500 mt-0.5">
                    아이폰은 홈 화면에 추가한 앱에서만 알림을 받을 수 있어요. Safari 공유 버튼에서 &lsquo;홈 화면에 추가&rsquo;를 누른 뒤 그 앱에서 켜 주세요.
                  </p>
                ) : !pushSupported ? (
                  <p className="text-[10px] text-yellow-600 dark:text-yellow-500 mt-0.5">이 브라우저는 푸시 알림을 지원하지 않아요</p>
                ) : permission === "denied" ? (
                  <p className="text-[10px] text-yellow-600 dark:text-yellow-500 mt-0.5">브라우저 설정에서 알림이 차단돼 있어요. 허용으로 바꾼 뒤 다시 시도하세요</p>
                ) : (
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    이 기기: {deviceSubscribed ? "켜짐" : "꺼짐"}
                    {deviceCount > 0 ? ` · 등록된 기기 ${deviceCount}대` : ""}
                  </p>
                )}
              </div>
              {!iosNeedsInstall && pushSupported && (
                <div className="flex flex-wrap gap-2">
                  {deviceSubscribed ? (
                    <Button variant="outline" size="sm" onClick={handleDisablePush} disabled={pushLoading}>
                      이 기기에서 끄기
                    </Button>
                  ) : (
                    <Button size="sm" onClick={handleEnablePush} disabled={pushLoading || isLoading || permission === "denied"}>
                      푸시 켜기
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleTestPush}
                    disabled={testLoading || deviceCount === 0}
                  >
                    테스트 알림 보내기
                  </Button>
                </div>
              )}
              {[
                { key: "taskRemindersEnabled", label: "시작 전 알림", hint: "블록이 시작되기 전에 알려드려요" },
                { key: "taskEndRemindersEnabled", label: "종료 시점 알림", hint: "블록이 끝났는데 할 일이 남아 있으면 물어봐요" },
                { key: "startNudgesEnabled", label: "시작 넛지", hint: "블록이 시작되고 5분이 지났는데 타이머가 꺼져 있으면 5분만 해 보자고 알려요" },
                { key: "transitionAlertsEnabled", label: "전환 알림", hint: "타이머가 도는 블록이 끝나기 5분 전에 마무리하라고 알려요" },
                { key: "overrunAlertsEnabled", label: "시간 초과 경고", hint: "블록이 끝났는데 타이머가 계속 돌아 다음 일정이 밀리면 알려요" },
                { key: "staleTaskAlertsEnabled", label: "방치된 할 일 알림", hint: "매일 오전 9시, 오래 두거나 3번 넘게 미룬 할 일을 모아서 알려요" },
              ].map(({ key, label, hint }) => (
                <div key={key} className="flex items-center justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px]">{label}</p>
                    <p className="text-xs text-muted-foreground">{hint}</p>
                  </div>
                  {isLoading ? (
                    <Skeleton className="h-5 w-9" />
                  ) : (
                    <Switch
                      aria-label={label}
                      checked={preferences?.[key as ToggleKey] ?? true}
                      onCheckedChange={(checked) =>
                        updatePreferences.mutate({ [key]: checked })
                      }
                      disabled={updatePreferences.isPending}
                    />
                  )}
                </div>
              ))}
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
