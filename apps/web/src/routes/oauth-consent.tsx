/**
 * OAuth consent screen for MCP connectors (Claude, ChatGPT, Cursor, ...).
 *
 * The API's /oauth/authorize validates the request and sends the browser here
 * with a signed `request`. The signed-in user approves or denies; the API
 * mints the authorization code and we bounce back to the app's redirect URI.
 */

import * as React from "react";
import { useNavigate } from "@tanstack/react-router";
import { ArrowLeftRight, BadgeCheck, CalendarClock, CalendarDays, CheckSquare, Lightbulb, Loader2, ShieldAlert, UserRound } from "lucide-react";
import { AuthLayout } from "@/components/layout/auth-layout";
import { AppLogo } from "@/components/settings/app-logo";
import { Button } from "@/components/ui";
import { useAuth } from "@/hooks/useAuth";
import { useSEO } from "@/hooks/useSEO";
import { withRedirect } from "@/lib/auth-redirect";
import { trackGoal } from "@/lib/analytics";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3001";

interface ConsentDetails {
  client: {
    name: string;
    uri: string | null;
    logoUri: string | null;
    verifiedDomain: string | null;
  };
  redirectHost: string;
  scopes: string[];
}

const PERMISSION_GROUPS = [
  {
    icon: CheckSquare,
    label: "할 일과 하위 할 일",
    read: "tasks:read",
    write: "tasks:write",
  },
  {
    icon: CalendarClock,
    label: "캘린더 타임블록",
    read: "time-blocks:read",
    write: "time-blocks:write",
  },
  {
    icon: Lightbulb,
    label: "아이디어 보드, 열, 카드, 체크리스트",
    read: "ideas:read",
    write: "ideas:write",
  },
  {
    icon: CalendarDays,
    label: "연결된 캘린더의 일정",
    read: "calendar:read",
    write: null,
  },
  {
    icon: UserRound,
    label: "프로필 (이름, 이메일, 시간대)",
    read: "user:read",
    write: "user:write",
  },
] as const;

function describeAccess(scopes: string[], read: string, write: string | null): string | null {
  const canRead = scopes.includes(read);
  const canWrite = write !== null && scopes.includes(write);
  if (canRead && canWrite) return "조회 및 수정";
  if (canWrite) return "수정";
  if (canRead) return "조회";
  return null;
}

function ConsentError({ title, message }: { title: string; message: string }) {
  return (
    <AuthLayout>
      <div className="flex flex-col items-center gap-3 text-center">
        <ShieldAlert className="h-8 w-8 text-destructive" />
        <h1 className="text-lg font-semibold tracking-tight">{title}</h1>
        <p className="text-sm text-muted-foreground">{message}</p>
        <a
          href="/docs/mcp/overview"
          className="text-sm text-foreground underline underline-offset-4"
        >
          AI 어시스턴트 연결 방법
        </a>
      </div>
    </AuthLayout>
  );
}

export default function OAuthConsentPage() {
  useSEO({
    title: "접근 승인",
    description: "AI 어시스턴트가 HyCalendar 계정에 연결하도록 허용합니다.",
    noindex: true,
  });
  const navigate = useNavigate();
  const { user, token, isAuthenticated, isLoading: isAuthLoading, logout } = useAuth();

  const params = React.useMemo(() => new URLSearchParams(window.location.search), []);
  const request = params.get("request");
  const upstreamError = params.get("error_description") ?? params.get("error");
  const currentPath = `${window.location.pathname}${window.location.search}`;

  const [details, setDetails] = React.useState<ConsentDetails | null>(null);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState<"allow" | "deny" | null>(null);

  React.useEffect(() => {
    if (!request) return;
    fetch(`${API_URL}/oauth/consent?request=${encodeURIComponent(request)}`)
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok) throw new Error(body.error_description ?? "승인 링크가 올바르지 않아요.");
        setDetails(body as ConsentDetails);
      })
      .catch((error: unknown) => {
        setLoadError(error instanceof Error ? error.message : "승인 링크가 올바르지 않아요.");
      });
  }, [request]);

  const decide = async (decision: "allow" | "deny") => {
    if (!request || !token) return;
    setSubmitting(decision);
    try {
      const res = await fetch(`${API_URL}/oauth/consent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ request, decision }),
      });
      if (res.status === 401) {
        logout();
        void navigate({ href: withRedirect("/login", currentPath), replace: true });
        return;
      }
      const body = await res.json();
      if (!res.ok || !body.redirectTo) {
        throw new Error(body.error_description ?? "문제가 생겼어요. 다시 연결해 주세요.");
      }
      if (decision === "allow") {
        trackGoal("connect_ai", { client: details?.client.name ?? "unknown" });
        // The goal is sent by XHR, which navigating away would cancel.
        await new Promise((resolve) => setTimeout(resolve, 300));
      }
      window.location.assign(body.redirectTo as string);
    } catch (error) {
      setSubmitting(null);
      setLoadError(error instanceof Error ? error.message : "문제가 생겼어요.");
    }
  };

  if (upstreamError) {
    return <ConsentError title="이 앱을 연결할 수 없어요" message={upstreamError} />;
  }
  if (!request) {
    return (
      <ConsentError
        title="승인할 내용이 없어요"
        message="Claude, ChatGPT 등 AI 어시스턴트에서 연결을 시작하면 이 화면으로 이동해요."
      />
    );
  }
  if (loadError) {
    return <ConsentError title="이 앱을 연결할 수 없어요" message={loadError} />;
  }
  if (!details || isAuthLoading) {
    return (
      <AuthLayout>
        <div className="flex items-center justify-center py-10">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      </AuthLayout>
    );
  }

  const { client } = details;

  return (
    <AuthLayout className="p-0">
      <div className="p-6 pb-5">
        <div className="mb-5 flex items-center justify-center gap-3">
          <AppLogo
            name={client.name}
            logoUri={client.logoUri}
            className="h-11 w-11 rounded-xl"
            imageClassName="h-7 w-7"
          />
          <ArrowLeftRight className="h-4 w-4 text-muted-foreground" />
          <img
            src="/hycalendar-icon.svg"
            alt=""
            className="h-11 w-11 rounded-xl border object-cover"
          />
        </div>

        <h1 className="text-center text-lg font-semibold tracking-tight">
          {client.name}이(가) HyCalendar 계정에 접근하려고 해요
        </h1>
        {client.verifiedDomain && (
          <p className="mt-1.5 flex items-center justify-center gap-1 text-xs text-muted-foreground">
            <BadgeCheck className="h-3.5 w-3.5 text-primary" />
            {client.verifiedDomain}에서 확인된 앱
          </p>
        )}
      </div>

      <div className="border-t px-6 py-4">
        <p className="mb-3 text-xs font-medium text-muted-foreground">
          {isAuthenticated ? "다음 권한을 갖게 돼요:" : "다음 권한을 요청하고 있어요:"}
        </p>
        <ul className="space-y-2.5">
          {PERMISSION_GROUPS.map(({ icon: Icon, label, read, write }) => {
            const access = describeAccess(details.scopes, read, write);
            if (!access) return null;
            return (
              <li key={label} className="flex items-center gap-2.5 text-sm">
                <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                <span className="flex-1">{label}</span>
                <span className="text-xs text-muted-foreground">{access}</span>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="border-t px-6 py-5">
        {isAuthenticated ? (
          <>
            <div className="mb-4 flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span className="truncate">
                <span className="font-medium text-foreground">{user?.email}</span>(으)로 로그인됨
              </span>
              <button
                type="button"
                className="shrink-0 underline underline-offset-4 hover:text-foreground"
                onClick={() => {
                  logout();
                  void navigate({ href: withRedirect("/login", currentPath) });
                }}
              >
                계정 전환
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="outline"
                className="h-9 text-[13px]"
                disabled={submitting !== null}
                onClick={() => decide("deny")}
              >
                {submitting === "deny" && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                취소
              </Button>
              <Button
                className="h-9 text-[13px]"
                disabled={submitting !== null}
                onClick={() => decide("allow")}
              >
                {submitting === "allow" && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                접근 허용
              </Button>
            </div>
          </>
        ) : (
          <div className="grid gap-2">
            <Button
              className="h-9 text-[13px]"
              onClick={() => void navigate({ href: withRedirect("/login", currentPath) })}
            >
              로그인하고 계속
            </Button>
            <Button
              variant="outline"
              className="h-9 text-[13px]"
              onClick={() => void navigate({ href: withRedirect("/register", currentPath) })}
            >
              계정 만들기
            </Button>
          </div>
        )}
        <p className="mt-4 text-center text-[11px] leading-relaxed text-muted-foreground">
          승인하면 <span className="font-medium">{details.redirectHost}</span>(으)로 돌아가요. 설정 → MCP에서 언제든 연결을 끊을 수 있어요.
        </p>
      </div>
    </AuthLayout>
  );
}
