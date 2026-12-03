import * as React from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Separator,
  Skeleton,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { DEFAULT_PREFERENCES } from "@/lib/themes";
import {
  useNotificationPreferences,
  useUpdateNotificationPreferences,
} from "@/hooks/useNotificationPreferences";
import type {
  HomeTabPreference,
  RolloverDestination,
  RolloverPosition,
  UserPreferences,
} from "@open-sunsama/types";

/** Rollover destination options */
const ROLLOVER_DESTINATION_OPTIONS = [
  { value: "next_day", label: "다음 날" },
  { value: "backlog", label: "백로그" },
] as const;

/** Rollover position options */
const ROLLOVER_POSITION_OPTIONS = [
  { value: "top", label: "맨 위" },
  { value: "bottom", label: "맨 아래" },
] as const;

const HOME_TAB_OPTIONS: { value: HomeTabPreference; label: string }[] = [
  { value: "board", label: "보드" },
  { value: "tasks", label: "할 일" },
  { value: "calendar", label: "캘린더" },
];

/**
 * Task settings component for managing task behavior preferences
 */
export function TaskSettings() {
  const { user, updateUser } = useAuth();
  const { data: preferences, isLoading, error } = useNotificationPreferences();
  const updatePreferences = useUpdateNotificationPreferences();
  const [isSavingHomeTab, setIsSavingHomeTab] = React.useState(false);

  const handleRolloverDestinationChange = async (value: string) => {
    try {
      await updatePreferences.mutateAsync({ rolloverDestination: value as RolloverDestination });
      const label = ROLLOVER_DESTINATION_OPTIONS.find((o) => o.value === value)?.label ?? value;
      toast({ title: "이월 위치를 저장했어요", description: `이제 할 일이 이월되는 곳: ${label}` });
    } catch {
      // Error toast is handled by the mutation's onError callback
    }
  };

  const handleRolloverPositionChange = async (value: string) => {
    try {
      await updatePreferences.mutateAsync({ rolloverPosition: value as RolloverPosition });
      const label = ROLLOVER_POSITION_OPTIONS.find((o) => o.value === value)?.label ?? value;
      toast({ title: "이월 순서를 저장했어요", description: `이월된 할 일이 목록의 ${label} 쪽에 놓여요` });
    } catch {
      // Error toast is handled by the mutation's onError callback
    }
  };

  const handleHomeTabChange = (value: string) => {
    const nextHomeTab = value as HomeTabPreference;
    const mergedPreferences: UserPreferences = {
      ...DEFAULT_PREFERENCES,
      ...(user?.preferences ?? {}),
      homeTab: nextHomeTab,
    };

    setIsSavingHomeTab(true);
    void updateUser({ preferences: mergedPreferences })
      .then(() => {
        const selectedOption = HOME_TAB_OPTIONS.find(
          (option) => option.value === nextHomeTab
        );
        toast({
          title: "홈 탭을 저장했어요",
          description: `/app을 열면 이제 다음으로 이동해요: ${
            selectedOption?.label ?? nextHomeTab
          }.`,
        });
      })
      .finally(() => {
        setIsSavingHomeTab(false);
      });
  };

  if (error) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>할 일</CardTitle>
          <CardDescription>할 일 동작을 설정하세요</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="text-center py-4">
            <p className="text-destructive text-[13px]">할 일 설정을 불러오지 못했어요</p>
            <p className="text-xs text-muted-foreground mt-1">
              {error instanceof Error ? error.message : "알 수 없는 오류"}
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>홈 탭</CardTitle>
          <CardDescription>
            /app에 들어갈 때 기본으로 열 탭을 고르세요
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-medium">기본 홈 화면</p>
              <p className="text-xs text-muted-foreground">
                이 설정은 모든 기기에서 동기화돼요.
              </p>
            </div>
            <Select
              value={user?.preferences?.homeTab ?? "board"}
              onValueChange={handleHomeTabChange}
              disabled={isSavingHomeTab}
            >
              <SelectTrigger className="w-28">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {HOME_TAB_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>할 일 이월</CardTitle>
          <CardDescription>
            매일 끝에 완료하지 못한 할 일을 어떻게 처리할지 설정하세요
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-medium">이월 위치</p>
                <p className="text-xs text-muted-foreground">
                  완료하지 못한 할 일을 어디로 보낼까요?
                </p>
              </div>
              {isLoading ? (
                <Skeleton className="h-8 w-28" />
              ) : (
                <Select
                  value={preferences?.rolloverDestination ?? "backlog"}
                  onValueChange={handleRolloverDestinationChange}
                  disabled={updatePreferences.isPending}
                >
                  <SelectTrigger className="w-28">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ROLLOVER_DESTINATION_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
            <Separator />
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-medium">이월 순서</p>
                <p className="text-xs text-muted-foreground">
                  이월된 할 일을 목록 어디에 놓을까요?
                </p>
              </div>
              {isLoading ? (
                <Skeleton className="h-8 w-28" />
              ) : (
                <Select
                  value={preferences?.rolloverPosition ?? "top"}
                  onValueChange={handleRolloverPositionChange}
                  disabled={updatePreferences.isPending}
                >
                  <SelectTrigger className="w-28">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ROLLOVER_POSITION_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default TaskSettings;
