import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type {
  NotificationPreferences,
  UpdateNotificationPreferencesInput,
} from "@open-sunsama/types";
import { getApi } from "@/lib/api";
import { toast } from "@/hooks/use-toast";

// API base URL for direct fetch calls (push subscription doesn't go through api-client)
const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:3001";

/**
 * Query key factory for notification preferences
 */
export const notificationPreferencesKeys = {
  all: ["notificationPreferences"] as const,
  preferences: () => [...notificationPreferencesKeys.all, "preferences"] as const,
};

/**
 * Fetch notification preferences for the current user
 * Preferences rarely change, so we use a longer staleTime to reduce refetches
 */
export function useNotificationPreferences() {
  return useQuery({
    queryKey: notificationPreferencesKeys.preferences(),
    queryFn: async (): Promise<NotificationPreferences> => {
      const api = getApi();
      return await api.notifications.getPreferences();
    },
    staleTime: 5 * 60 * 1000, // 5 minutes - preferences don't change often
  });
}

/**
 * Update notification preferences
 */
export function useUpdateNotificationPreferences() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: UpdateNotificationPreferencesInput): Promise<NotificationPreferences> => {
      const api = getApi();
      return await api.notifications.updatePreferences(data);
    },
    onSuccess: (updatedPreferences) => {
      // Update the cache with the new preferences
      queryClient.setQueryData(
        notificationPreferencesKeys.preferences(),
        updatedPreferences
      );
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        title: "설정을 저장하지 못했어요",
        description: error instanceof Error ? error.message : "알 수 없는 오류",
      });
    },
  });
}

/**
 * Request browser notification permission
 */
export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (!("Notification" in window)) {
    toast({
      variant: "destructive",
      title: "지원하지 않아요",
      description: "이 브라우저는 알림을 지원하지 않아요.",
    });
    return "denied";
  }

  if (Notification.permission === "granted") {
    return "granted";
  }

  if (Notification.permission === "denied") {
    toast({
      variant: "destructive",
      title: "권한이 거부됐어요",
      description: "브라우저 설정에서 알림을 허용해 주세요.",
    });
    return "denied";
  }

  try {
    const permission = await Notification.requestPermission();
    return permission;
  } catch {
    return "denied";
  }
}

/**
 * Check if browser notifications are supported and permission is granted
 */
export function getNotificationPermissionStatus(): {
  supported: boolean;
  permission: NotificationPermission | null;
} {
  if (!("Notification" in window)) {
    return { supported: false, permission: null };
  }
  return { supported: true, permission: Notification.permission };
}

// ============================================================================
// Web Push Notification Functions
// ============================================================================

/**
 * Check if push notifications are supported by the browser
 */
export function isPushSupported(): boolean {
  return (
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

/**
 * Register the service worker for push notifications
 */
export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) {
    console.warn("[Push] Service workers not supported");
    return null;
  }

  try {
    const registration = await navigator.serviceWorker.register("/sw.js", {
      scope: "/",
    });
    console.log("[Push] Service worker registered:", registration.scope);
    return registration;
  } catch (error) {
    console.error("[Push] Service worker registration failed:", error);
    return null;
  }
}

/**
 * Get the VAPID public key from the API server
 */
async function getVapidPublicKey(): Promise<string | null> {
  try {
    const response = await fetch(`${API_BASE_URL}/push/vapid-public-key`);
    const data = await response.json();
    
    if (data.success && data.data?.publicKey) {
      return data.data.publicKey;
    }
    return null;
  } catch (error) {
    console.error("[Push] Failed to get VAPID public key:", error);
    return null;
  }
}

/**
 * Convert a base64 string to Uint8Array for applicationServerKey
 */
function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

/**
 * Send the push subscription to the backend
 */
async function sendSubscriptionToServer(
  subscription: PushSubscription
): Promise<boolean> {
  const token = localStorage.getItem("open_sunsama_token");
  
  if (!token) {
    console.error("[Push] No auth token available");
    return false;
  }

  try {
    const p256dh = subscription.getKey("p256dh");
    const auth = subscription.getKey("auth");
    
    if (!p256dh || !auth) {
      console.error("[Push] Missing subscription keys");
      return false;
    }

    const response = await fetch(`${API_BASE_URL}/push/subscribe`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`,
      },
      body: JSON.stringify({
        endpoint: subscription.endpoint,
        keys: {
          p256dh: btoa(String.fromCharCode(...new Uint8Array(p256dh))),
          auth: btoa(String.fromCharCode(...new Uint8Array(auth))),
        },
        expirationTime: subscription.expirationTime,
      }),
    });

    const data = await response.json();
    return data.success === true;
  } catch (error) {
    console.error("[Push] Failed to send subscription to server:", error);
    return false;
  }
}

/**
 * Remove push subscription from the backend
 */
async function removeSubscriptionFromServer(endpoint: string): Promise<boolean> {
  const token = localStorage.getItem("open_sunsama_token");
  
  if (!token) {
    return false;
  }

  try {
    const response = await fetch(`${API_BASE_URL}/push/subscribe`, {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`,
      },
      body: JSON.stringify({ endpoint }),
    });

    const data = await response.json();
    return data.success === true;
  } catch (error) {
    console.error("[Push] Failed to remove subscription from server:", error);
    return false;
  }
}

/**
 * Subscribe to push notifications
 * This handles the full flow: service worker, permission, subscription, and API
 */
export async function subscribeToPush(): Promise<{
  success: boolean;
  error?: string;
}> {
  // Check browser support
  if (!isPushSupported()) {
    return { success: false, error: "이 브라우저는 푸시 알림을 지원하지 않아요" };
  }

  // Request permission
  const permission = await requestNotificationPermission();
  if (permission !== "granted") {
    return { success: false, error: "알림 권한이 거부됐어요" };
  }

  // Register service worker
  const registration = await registerServiceWorker();
  if (!registration) {
    return { success: false, error: "서비스 워커를 등록하지 못했어요" };
  }

  // Get VAPID public key
  const vapidPublicKey = await getVapidPublicKey();
  if (!vapidPublicKey) {
    return { success: false, error: "서버에 푸시 알림이 설정되지 않았어요" };
  }

  try {
    // Check for existing subscription
    let subscription = await registration.pushManager.getSubscription();
    
    if (!subscription) {
      // Create new subscription
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
      });
    }

    // Send subscription to server
    const sent = await sendSubscriptionToServer(subscription);
    if (!sent) {
      return { success: false, error: "서버에 구독 정보를 저장하지 못했어요" };
    }

    return { success: true };
  } catch (error) {
    console.error("[Push] Subscription failed:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "알 수 없는 오류",
    };
  }
}

/**
 * Unsubscribe from push notifications
 */
export async function unsubscribeFromPush(): Promise<{
  success: boolean;
  error?: string;
}> {
  if (!("serviceWorker" in navigator)) {
    return { success: true }; // Nothing to unsubscribe
  }

  try {
    const registration = await navigator.serviceWorker.getRegistration();
    const subscription = await registration?.pushManager.getSubscription();

    if (subscription) {
      // Remove from server first
      await removeSubscriptionFromServer(subscription.endpoint);
      
      // Then unsubscribe locally
      await subscription.unsubscribe();
    }

    return { success: true };
  } catch (error) {
    console.error("[Push] Unsubscribe failed:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "알 수 없는 오류",
    };
  }
}

/**
 * Check if currently subscribed to push notifications
 */
export async function isPushSubscribed(): Promise<boolean> {
  if (!("serviceWorker" in navigator)) {
    return false;
  }

  try {
    // getRegistration() resolves even when no worker is registered, unlike
    // `ready`, which would wait forever on a device that never enabled push.
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration) return false;
    const subscription = await registration.pushManager.getSubscription();
    return subscription !== null;
  } catch {
    return false;
  }
}

/** iPhone/iPad (including iPadOS reporting itself as a Mac). */
export function isIOSDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

/** True when running as an installed app (iOS "Add to Home Screen" or a desktop PWA). */
export function isStandalonePwa(): boolean {
  if (typeof window === "undefined") return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  return (
    nav.standalone === true ||
    window.matchMedia?.("(display-mode: standalone)").matches === true
  );
}

/** Number of devices the account has registered for push. */
export async function fetchPushDeviceCount(): Promise<number> {
  const token = localStorage.getItem("open_sunsama_token");
  if (!token) return 0;
  try {
    const response = await fetch(`${API_BASE_URL}/push/subscriptions`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await response.json();
    return data.success && Array.isArray(data.data) ? data.data.length : 0;
  } catch {
    return 0;
  }
}

/** Ask the server to push a test notification to every registered device. */
export async function sendTestPush(): Promise<{
  success: boolean;
  sent: number;
  error?: string;
}> {
  const token = localStorage.getItem("open_sunsama_token");
  if (!token) return { success: false, sent: 0, error: "로그인이 필요해요" };
  try {
    const response = await fetch(`${API_BASE_URL}/push/test`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await response.json();
    if (!data.success) {
      return {
        success: false,
        sent: 0,
        error:
          response.status === 503
            ? "서버에 푸시 알림이 설정되지 않았어요"
            : "테스트 알림을 보내지 못했어요",
      };
    }
    const sent = data.data?.sent ?? 0;
    if (sent === 0) {
      return {
        success: false,
        sent,
        error:
          data.data?.failed > 0
            ? "기기에 알림을 전달하지 못했어요. 푸시를 껐다 다시 켜 보세요"
            : "등록된 기기가 없어요. 먼저 이 기기에서 푸시를 켜세요",
      };
    }
    return { success: true, sent };
  } catch {
    return { success: false, sent: 0, error: "서버에 연결하지 못했어요" };
  }
}

/**
 * Hook for managing push notification subscription
 * Integrates with the notification preferences toggle
 */
export function useUpdatePushSubscription() {
  const updatePreferences = useUpdateNotificationPreferences();

  return useMutation({
    mutationFn: async (enabled: boolean) => {
      if (enabled) {
        const result = await subscribeToPush();
        if (!result.success) {
          throw new Error(result.error || "푸시 알림을 켜지 못했어요");
        }
      } else {
        const result = await unsubscribeFromPush();
        if (!result.success) {
          throw new Error(result.error || "푸시 알림을 끄지 못했어요");
        }
      }
      
      // Update preferences on server
      await updatePreferences.mutateAsync({ pushNotificationsEnabled: enabled });
      
      return enabled;
    },
    onSuccess: (enabled) => {
      toast({
        title: enabled ? "푸시 알림을 켰어요" : "푸시 알림을 껐어요",
        description: enabled
          ? "할 일 알림을 푸시로 받아요."
          : "푸시 알림을 껐어요.",
      });
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        title: "푸시 알림을 변경하지 못했어요",
        description: error instanceof Error ? error.message : "알 수 없는 오류",
      });
    },
  });
}

// Re-export types for convenience
export type { NotificationPreferences, UpdateNotificationPreferencesInput };
