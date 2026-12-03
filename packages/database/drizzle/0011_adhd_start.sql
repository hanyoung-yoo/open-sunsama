ALTER TABLE "notification_preferences" ADD COLUMN IF NOT EXISTS "start_nudges_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "notification_preferences" ADD COLUMN IF NOT EXISTS "transition_alerts_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "notification_preferences" ADD COLUMN IF NOT EXISTS "overrun_alerts_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN IF NOT EXISTS "first_step" text;--> statement-breakpoint
ALTER TABLE "time_blocks" ADD COLUMN IF NOT EXISTS "replaces_block_id" uuid;--> statement-breakpoint
ALTER TABLE "time_blocks" ADD COLUMN IF NOT EXISTS "started_at" timestamp;--> statement-breakpoint
ALTER TABLE "time_blocks" ADD COLUMN IF NOT EXISTS "start_nudged_at" timestamp;--> statement-breakpoint
ALTER TABLE "time_blocks" ADD COLUMN IF NOT EXISTS "transition_notified_at" timestamp;--> statement-breakpoint
ALTER TABLE "time_blocks" ADD COLUMN IF NOT EXISTS "overrun_notified_at" timestamp;