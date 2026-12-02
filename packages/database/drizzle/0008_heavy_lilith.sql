ALTER TABLE "time_blocks" ADD COLUMN IF NOT EXISTS "calendar_id" uuid;--> statement-breakpoint
ALTER TABLE "time_blocks" ADD COLUMN IF NOT EXISTS "external_event_id" uuid;