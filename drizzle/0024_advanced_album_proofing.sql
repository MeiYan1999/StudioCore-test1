CREATE TABLE `drive_video_comments` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`video_id` text NOT NULL,
	`at_seconds` real NOT NULL,
	`body` text NOT NULL,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`video_id`) REFERENCES `drive_share_files`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `drive_video_comments_video_idx` ON `drive_video_comments` (`video_id`,`at_seconds`);--> statement-breakpoint
ALTER TABLE `photo_selections` ADD `markup` text;