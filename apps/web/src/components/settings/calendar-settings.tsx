import { TaskCalendarSetting } from "./task-calendar-setting";
import * as React from "react";
import { Clock, Loader2, Plus } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Button,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Label,
} from "@/components/ui";
import { useAuth } from "@/hooks/useAuth";
import { formatHourLabel } from "@/lib/time-format";
import { toast } from "@/hooks/use-toast";
import {
  useCalendarAccounts,
  useCalendars,
  useDisconnectAccount,
  useSyncAccount,
  useUpdateCalendar,
  useInitiateOAuth,
  type Calendar,
} from "@/hooks/useCalendars";
import { ICloudConnectDialog } from "./icloud-connect-dialog";
import { GoogleIcon, OutlookIcon, ICloudIcon } from "./calendar-provider-icons";
import { AccountCard } from "./calendar-account-card";
import { RemoveAccountDialog } from "./remove-account-dialog";

function WorkingHoursCard() {
  const { user, updateUser } = useAuth();
  const [isSaving, setIsSaving] = React.useState(false);

  const workStartHour = user?.preferences?.workStartHour ?? 9;
  const workEndHour = user?.preferences?.workEndHour ?? 18;

  const handleStartChange = async (value: string) => {
    const hour = parseInt(value, 10);
    if (hour >= workEndHour) {
      toast({ variant: "destructive", title: "시작 시간은 종료 시간보다 빨라야 해요" });
      return;
    }
    setIsSaving(true);
    await updateUser({
      preferences: {
        ...(user?.preferences ?? { themeMode: "system" as const, colorTheme: "default", fontFamily: "geist" }),
        workStartHour: hour,
        workEndHour,
      },
    });
    setIsSaving(false);
    toast({ title: "근무 시간을 저장했어요" });
  };

  const handleEndChange = async (value: string) => {
    const hour = parseInt(value, 10);
    if (hour <= workStartHour) {
      toast({ variant: "destructive", title: "종료 시간은 시작 시간보다 늦어야 해요" });
      return;
    }
    setIsSaving(true);
    await updateUser({
      preferences: {
        ...(user?.preferences ?? { themeMode: "system" as const, colorTheme: "default", fontFamily: "geist" }),
        workStartHour,
        workEndHour: hour,
      },
    });
    setIsSaving(false);
    toast({ title: "근무 시간을 저장했어요" });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Clock className="h-5 w-5" />
          근무 시간
        </CardTitle>
        <CardDescription>
          Set your working hours for auto-scheduling. Tasks will be scheduled within these hours when possible.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex items-end gap-3">
          <div className="min-w-0 flex-1 space-y-2">
            <Label>시작 시간</Label>
            <Select value={String(workStartHour)} onValueChange={handleStartChange} disabled={isSaving}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Array.from({ length: 24 }, (_, i) => (
                  <SelectItem key={i} value={String(i)}>
                    {formatHourLabel(i, "full")}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <span className="pb-2 text-muted-foreground">~</span>
          <div className="min-w-0 flex-1 space-y-2">
            <Label>종료 시간</Label>
            <Select value={String(workEndHour)} onValueChange={handleEndChange} disabled={isSaving}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Array.from({ length: 24 }, (_, i) => (
                  <SelectItem key={i} value={String(i)}>
                    {formatHourLabel(i, "full")}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function CalendarDisplayCard() {
  const { user, updateUser } = useAuth();
  const [isSaving, setIsSaving] = React.useState(false);

  const showDeclinedEvents = user?.preferences?.showDeclinedEvents ?? true;
  const showProjectedTasks = user?.preferences?.showProjectedTasks ?? true;
  const showActualTime = user?.preferences?.showActualTime ?? true;

  const savePreference = async (
    key: "showDeclinedEvents" | "showProjectedTasks" | "showActualTime",
    checked: boolean,
    toastTitle: string
  ) => {
    setIsSaving(true);
    await updateUser({
      preferences: {
        ...(user?.preferences ?? { themeMode: "system" as const, colorTheme: "default", fontFamily: "geist" }),
        [key]: checked,
      },
    });
    setIsSaving(false);
    toast({ title: toastTitle });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>캘린더 표시</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-0.5">
            <Label htmlFor="show-declined-events">거절한 일정 표시</Label>
            <p className="text-sm text-muted-foreground">
              거절한 회의를 흐리게, 취소선과 함께 캘린더에 남겨요
            </p>
          </div>
          <Switch
            id="show-declined-events"
            checked={showDeclinedEvents}
            onCheckedChange={(checked) =>
              savePreference(
                "showDeclinedEvents",
                checked,
                checked ? "거절한 일정을 표시해요" : "거절한 일정을 숨겨요"
              )
            }
            disabled={isSaving}
          />
        </div>
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-0.5">
            <Label htmlFor="show-projected-tasks">예정된 할 일 표시</Label>
            <p className="text-sm text-muted-foreground">
              아직 타임블록이 없는 할 일을 캘린더에 점선 블록으로 그려요
            </p>
          </div>
          <Switch
            id="show-projected-tasks"
            checked={showProjectedTasks}
            onCheckedChange={(checked) =>
              savePreference(
                "showProjectedTasks",
                checked,
                checked ? "예정된 할 일을 표시해요" : "예정된 할 일을 숨겨요"
              )
            }
            disabled={isSaving}
          />
        </div>
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-0.5">
            <Label htmlFor="show-actual-time">캘린더에 실제 시간 표시</Label>
            <p className="text-sm text-muted-foreground">
              타이머로 기록한 실제 작업 시간을 계획한 타임블록 옆에 보여줘요
            </p>
          </div>
          <Switch
            id="show-actual-time"
            checked={showActualTime}
            onCheckedChange={(checked) =>
              savePreference(
                "showActualTime",
                checked,
                checked ? "실제 시간을 표시해요" : "실제 시간을 숨겨요"
              )
            }
            disabled={isSaving}
          />
        </div>
      </CardContent>
    </Card>
  );
}

/**
 * Calendar Settings Tab
 * Manages calendar account connections and individual calendar settings
 */
export function CalendarSettings() {
  const [iCloudDialogOpen, setICloudDialogOpen] = React.useState(false);
  const [removeDialogOpen, setRemoveDialogOpen] = React.useState(false);
  const [accountToRemove, setAccountToRemove] = React.useState<Parameters<typeof RemoveAccountDialog>[0]["account"]>(null);

  const { data: accounts, isLoading: isLoadingAccounts } = useCalendarAccounts();
  const { data: calendars, isLoading: isLoadingCalendars } = useCalendars();
  const disconnectMutation = useDisconnectAccount();
  const syncMutation = useSyncAccount();
  const updateCalendarMutation = useUpdateCalendar();
  const initiateOAuthMutation = useInitiateOAuth();

  const isLoading = isLoadingAccounts || isLoadingCalendars;

  // Group calendars by account
  const calendarsByAccount = React.useMemo(() => {
    if (!calendars) return {};
    return calendars.reduce<Record<string, Calendar[]>>((acc, calendar) => {
      const accountCalendars = acc[calendar.accountId] ?? [];
      accountCalendars.push(calendar);
      acc[calendar.accountId] = accountCalendars;
      return acc;
    }, {});
  }, [calendars]);

  const handleConnectGoogle = () => {
    initiateOAuthMutation.mutate("google");
  };

  const handleConnectOutlook = () => {
    initiateOAuthMutation.mutate("outlook");
  };

  const handleRemoveAccount = () => {
    if (accountToRemove) {
      disconnectMutation.mutate(accountToRemove.id, {
        onSuccess: () => {
          setRemoveDialogOpen(false);
          setAccountToRemove(null);
        },
      });
    }
  };

  const handleUpdateCalendar = (
    calendarId: string,
    data: {
      isEnabled?: boolean;
      isDefaultForEvents?: boolean;
      isDefaultForTasks?: boolean;
      defaultChannelId?: string | null;
      color?: string | null;
    }
  ) => {
    updateCalendarMutation.mutate({ calendarId, data });
  };

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>캘린더 연동</CardTitle>
          <CardDescription>
            캘린더를 연결해 할 일과 일정을 함께 보세요
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            <span className="ml-2 text-sm text-muted-foreground">불러오는 중…</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <WorkingHoursCard />
      <CalendarDisplayCard />
      <TaskCalendarSetting />
      <Card>
        <CardHeader>
          <CardTitle>캘린더 연동</CardTitle>
          <CardDescription>
            캘린더를 연결해 할 일과 일정을 함께 보고 일정 겹침을 피하세요
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-6">
          {/* Connect buttons */}
          <div className="flex flex-wrap gap-2">
            <Button 
              variant="outline" 
              onClick={handleConnectGoogle}
              disabled={initiateOAuthMutation.isPending}
            >
              {initiateOAuthMutation.isPending && initiateOAuthMutation.variables === "google" ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <GoogleIcon className="mr-2 h-4 w-4" />
              )}
              Google 캘린더 추가
            </Button>
            <Button 
              variant="outline" 
              onClick={handleConnectOutlook}
              disabled={initiateOAuthMutation.isPending}
            >
              {initiateOAuthMutation.isPending && initiateOAuthMutation.variables === "outlook" ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <OutlookIcon className="mr-2 h-4 w-4" />
              )}
              Outlook 추가
            </Button>
            <Button variant="outline" onClick={() => setICloudDialogOpen(true)}>
              <ICloudIcon className="mr-2 h-4 w-4" />
              iCloud 추가
            </Button>
          </div>

          {/* Connected accounts */}
          {accounts && accounts.length > 0 ? (
            <div className="space-y-4">
              <h3 className="text-sm font-medium">연결된 계정</h3>
              {accounts.map((account) => (
                <AccountCard
                  key={account.id}
                  account={account}
                  calendars={calendarsByAccount[account.id] || []}
                  onSync={() => syncMutation.mutate({ accountId: account.id })}
                  onForceResync={() =>
                    syncMutation.mutate({
                      accountId: account.id,
                      force: true,
                    })
                  }
                  onRemove={() => {
                    setAccountToRemove(account);
                    setRemoveDialogOpen(true);
                  }}
                  onUpdateCalendar={handleUpdateCalendar}
                  isSyncing={
                    syncMutation.isPending &&
                    syncMutation.variables?.accountId === account.id
                  }
                  isUpdatingCalendar={updateCalendarMutation.isPending}
                />
              ))}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed p-8 text-center">
              <Plus className="mx-auto h-8 w-8 text-muted-foreground/50" />
              <h3 className="mt-2 text-sm font-medium">연결된 캘린더가 없어요</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                캘린더 계정을 연결하면 일정을 할 일과 함께 볼 수 있어요
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Dialogs */}
      <ICloudConnectDialog
        open={iCloudDialogOpen}
        onOpenChange={setICloudDialogOpen}
      />
      <RemoveAccountDialog
        account={accountToRemove}
        open={removeDialogOpen}
        onOpenChange={setRemoveDialogOpen}
        onConfirm={handleRemoveAccount}
        isLoading={disconnectMutation.isPending}
      />
    </div>
  );
}
