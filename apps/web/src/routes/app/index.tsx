import * as React from "react";
import { useNavigate } from "@tanstack/react-router";
import { useAuth } from "@/hooks/useAuth";
import { BoardPageContent } from "@/components/app/board-page-content";
import { pendingHomeTabRedirect, spendHomeTab } from "@/lib/home-tab";

export default function TasksPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const homeTab = user?.preferences?.homeTab ?? "board";
  // Decided once per mount: the home tab only picks where the app opens.
  const [redirectTo] = React.useState(() => pendingHomeTabRedirect(homeTab));

  React.useEffect(() => {
    spendHomeTab();
    if (redirectTo) void navigate({ to: redirectTo, replace: true });
  }, [redirectTo, navigate]);

  if (redirectTo) return null;
  return <BoardPageContent />;
}
