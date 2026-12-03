ALTER TABLE "notification_preferences" ADD COLUMN IF NOT EXISTS "task_end_reminders_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "notification_preferences" ADD COLUMN IF NOT EXISTS "stale_task_alerts_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN IF NOT EXISTS "rollover_count" integer DEFAULT 0 NOT NULL;