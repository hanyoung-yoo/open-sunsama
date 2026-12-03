import * as React from "react";
import { onlineManager, useQueryClient } from "@tanstack/react-query";
import { CloudOff } from "lucide-react";
import { lastSyncedAt, offlineLabel } from "@/lib/offline";

function subscribe(onChange: () => void): () => void {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/**
 * A thin strip under the header while the device is offline. The app keeps
 * showing the last data it fetched; this says how old it is. Coming back
 * online hides it, and React Query refetches (`refetchOnReconnect`).
 */
export function OfflineBanner() {
  const online = React.useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true
  );
  const queryClient = useQueryClient();
  const [syncedAt, setSyncedAt] = React.useState<number | null>(null);

  React.useEffect(() => {
    // React Query starts out assuming it is online; opened offline, it
    // would keep retrying instead of waiting for the connection.
    onlineManager.setOnline(online);
    if (!online) setSyncedAt(lastSyncedAt(queryClient.getQueryCache().getAll()));
  }, [online, queryClient]);

  if (online) return null;
  return (
    <div
      role="status"
      className="flex h-6 shrink-0 items-center justify-center gap-1.5 bg-muted text-[11px] font-medium text-muted-foreground"
    >
      <CloudOff className="h-3 w-3" aria-hidden />
      {offlineLabel(syncedAt)}
    </div>
  );
}
