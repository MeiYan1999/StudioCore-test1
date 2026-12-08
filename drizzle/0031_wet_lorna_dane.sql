ALTER TABLE `appointments` ADD `google_event_id` text;--> statement-breakpoint
ALTER TABLE `appointments` ADD `google_etag` text;--> statement-breakpoint
ALTER TABLE `appointments` ADD `google_synced_at` integer;--> statement-breakpoint
ALTER TABLE `appointments` ADD `google_sync_error` text;--> statement-breakpoint
ALTER TABLE `google_calendar_connections` ADD `can_write` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `google_calendar_connections` ADD `sync_token` text;--> statement-breakpoint
ALTER TABLE `google_calendar_connections` ADD `channel_id` text;--> statement-breakpoint
ALTER TABLE `google_calendar_connections` ADD `channel_resource_id` text;--> statement-breakpoint
ALTER TABLE `google_calendar_connections` ADD `channel_token_hash` text;--> statement-breakpoint
ALTER TABLE `google_calendar_connections` ADD `channel_expires_at` integer;--> statement-breakpoint
ALTER TABLE `google_calendar_connections` ADD `last_synced_at` integer;--> statement-breakpoint
ALTER TABLE `google_calendar_connections` ADD `last_error` text;