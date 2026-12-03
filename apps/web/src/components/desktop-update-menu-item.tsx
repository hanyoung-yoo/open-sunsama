/**
 * "업데이트 확인" menu item for the desktop app.
 *
 * Renders the current app version plus a manual update check that always gives
 * feedback via toast — "you're on the latest" when current, an actionable
 * "update now" when behind. Complements the passive auto-check banner, which is
 * invisible when there's nothing to install. Renders nothing on web.
 */

import * as React from "react";
import { RefreshCw } from "lucide-react";
import { isDesktop } from "@/lib/desktop";
import {
  getAppVersion,
  checkForUpdate,
  downloadAndInstallUpdate,
} from "@/lib/updater";
import { toast } from "@/hooks/use-toast";
import { DropdownMenuItem, ToastAction } from "@/components/ui";

export function DesktopUpdateMenuItem() {
  const [version, setVersion] = React.useState<string | null>(null);
  const [checking, setChecking] = React.useState(false);

  React.useEffect(() => {
    if (!isDesktop()) return;
    void getAppVersion().then(setVersion);
  }, []);

  if (!isDesktop()) return null;

  const handleCheck = async (event: Event) => {
    // Keep the dropdown from closing so the spinner stays visible.
    event.preventDefault();
    if (checking) return;
    setChecking(true);

    try {
      const update = await checkForUpdate();

      if (update) {
        toast({
          title: `버전 ${update.version}을(를) 사용할 수 있어요`,
          description: "HyCalendar 새 버전을 설치할 수 있어요.",
          action: (
            <ToastAction
              altText="지금 업데이트"
              onClick={() => {
                void handleInstall(update.version);
              }}
            >
              지금 업데이트
            </ToastAction>
          ),
        });
      } else {
        toast({
          title: "최신 버전이에요",
          description: version
            ? `HyCalendar ${version}이(가) 최신 버전이에요.`
            : "최신 버전을 사용 중이에요.",
        });
      }
    } catch (err) {
      toast({
        variant: "destructive",
        title: "업데이트를 확인할 수 없어요",
        description:
          err instanceof Error ? err.message : String(err || "잠시 후 다시 시도해 주세요."),
      });
    } finally {
      setChecking(false);
    }
  };

  const handleInstall = async (nextVersion: string) => {
    const { id, update, dismiss } = toast({
      title: `${nextVersion} 설치 중…`,
      description: "업데이트를 다운로드하고 있어요. 준비되면 앱이 다시 시작돼요.",
      duration: Infinity,
    });

    try {
      await downloadAndInstallUpdate();
      // Normally the app relaunches before reaching here.
      dismiss();
    } catch (err) {
      update({
        id,
        variant: "destructive",
        title: "업데이트 실패",
        description:
          err instanceof Error ? err.message : String(err || "잠시 후 다시 시도해 주세요."),
      });
    }
  };

  return (
    <DropdownMenuItem
      className="text-[13px] py-1.5 cursor-pointer"
      onSelect={(e) => {
        void handleCheck(e);
      }}
    >
      <RefreshCw
        className={`mr-2 h-3.5 w-3.5 ${checking ? "animate-spin" : ""}`}
      />
      <span className="flex-1">업데이트 확인</span>
      {version && (
        <span className="ml-2 text-[11px] text-muted-foreground tabular-nums">
          {version}
        </span>
      )}
    </DropdownMenuItem>
  );
}
