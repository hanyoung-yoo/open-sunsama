/**
 * Delivers one prepared push notification to every device a user subscribed.
 * Checks enqueue these jobs (with singleton keys) instead of sending inline.
 */
import type PgBoss from "pg-boss";
import { getPgBoss, JOBS } from "../../lib/pgboss.js";
import {
  sendPushToUser,
  type PushNotificationPayload,
} from "../../lib/web-push.js";

export interface SendPushPayload {
  userId: string;
  notification: PushNotificationPayload;
}

/** Seconds a singleton key blocks a repeat send; longer than any window. */
const DEDUPE_SECONDS = 86400;

/** Queue one push, deduplicated by `singletonKey`. */
export async function enqueuePush(
  payload: SendPushPayload,
  singletonKey: string
): Promise<void> {
  const boss = await getPgBoss();
  await boss.send(JOBS.SEND_PUSH, payload, {
    singletonKey,
    singletonSeconds: DEDUPE_SECONDS,
    retryLimit: 2,
  });
}

export async function processSendPush(
  job: PgBoss.Job<SendPushPayload>
): Promise<void> {
  const { userId, notification } = job.data;
  const result = await sendPushToUser(userId, notification);
  if (result.sent === 0 && result.errors.length > 0) {
    // Expired endpoints are already removed; other failures are logged only,
    // since retrying a push to a dead device never helps.
    console.warn(
      `[Push] No delivery for user ${userId} (${notification.data?.type}): ${result.errors.join("; ")}`
    );
  }
}
