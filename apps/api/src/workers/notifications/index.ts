/**
 * Push notification workers: start reminders, end-of-block prompts, start
 * nudges / transition / overrun alerts, the morning stale-task digest and
 * the shared push sender. Independent of
 * EMAIL_WORKERS_ENABLED so push works without any mail provider.
 */
import type PgBoss from "pg-boss";
import { getPgBoss, JOBS } from "../../lib/pgboss.js";
import {
  type TaskReminderCheckPayload,
  processTaskReminderCheck,
} from "../email/task-reminder.js";
import { type TaskEndCheckPayload, processTaskEndCheck } from "./end-check.js";
import {
  type StaleTaskCheckPayload,
  processStaleTaskCheck,
} from "./stale-check.js";
import { type SendPushPayload, processSendPush } from "./send-push.js";
import { type BlockCheckPayload, processBlockCheck } from "./block-check.js";

export async function registerNotificationWorkers(): Promise<void> {
  const boss = await getPgBoss();

  await boss.createQueue(JOBS.TASK_REMINDER_CHECK);
  await boss.createQueue(JOBS.TASK_END_CHECK);
  await boss.createQueue(JOBS.STALE_TASK_CHECK);
  await boss.createQueue(JOBS.BLOCK_CHECK);
  await boss.createQueue(JOBS.SEND_PUSH);

  for (const [name, key] of [
    [JOBS.TASK_REMINDER_CHECK, "task-reminder-check-schedule"],
    [JOBS.TASK_END_CHECK, "task-end-check-schedule"],
    [JOBS.STALE_TASK_CHECK, "stale-task-check-schedule"],
    [JOBS.BLOCK_CHECK, "block-check-schedule"],
  ] as const) {
    await boss.schedule(name, "* * * * *", {}, { tz: "UTC", singletonKey: key });
  }

  await boss.work(
    JOBS.TASK_REMINDER_CHECK,
    async (jobs: PgBoss.Job<TaskReminderCheckPayload>[]) => {
      for (const job of jobs) await processTaskReminderCheck(job);
    }
  );
  await boss.work(
    JOBS.TASK_END_CHECK,
    async (jobs: PgBoss.Job<TaskEndCheckPayload>[]) => {
      for (const job of jobs) await processTaskEndCheck(job);
    }
  );
  await boss.work(
    JOBS.STALE_TASK_CHECK,
    async (jobs: PgBoss.Job<StaleTaskCheckPayload>[]) => {
      for (const job of jobs) await processStaleTaskCheck(job);
    }
  );
  await boss.work(
    JOBS.BLOCK_CHECK,
    async (jobs: PgBoss.Job<BlockCheckPayload>[]) => {
      for (const job of jobs) await processBlockCheck(job);
    }
  );
  await boss.work(
    JOBS.SEND_PUSH,
    { batchSize: 10 },
    async (jobs: PgBoss.Job<SendPushPayload>[]) => {
      await Promise.all(jobs.map((job) => processSendPush(job)));
    }
  );

  console.log("[Notification Workers] Registered and scheduled");
}
