CREATE TABLE `smart_proposals` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`branch_id` text NOT NULL,
	`created_by` text NOT NULL,
	`order_id` text,
	`title` text NOT NULL,
	`client_name` text NOT NULL,
	`client_phone` text NOT NULL,
	`client_email` text DEFAULT '' NOT NULL,
	`event_date` text DEFAULT '' NOT NULL,
	`start_time` text DEFAULT '' NOT NULL,
	`end_time` text DEFAULT '' NOT NULL,
	`deposit_percent` real DEFAULT 30 NOT NULL,
	`intro` text DEFAULT '' NOT NULL,
	`packages_json` text NOT NULL,
	`addons_json` text NOT NULL,
	`terms` text DEFAULT '' NOT NULL,
	`token` text NOT NULL,
	`token_encrypted` text NOT NULL,
	`selection` text,
	`accepted_at` integer,
	`revoked_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `staff`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `smart_proposals_token_unique` ON `smart_proposals` (`token`);--> statement-breakpoint
CREATE UNIQUE INDEX `smart_proposals_order_unique` ON `smart_proposals` (`order_id`);--> statement-breakpoint
CREATE INDEX `smart_proposals_tenant_branch_idx` ON `smart_proposals` (`tenant_id`,`branch_id`,`created_at`);--> statement-breakpoint
ALTER TABLE `appointments` ADD `questionnaire` text;--> statement-breakpoint
ALTER TABLE `appointments` ADD `questionnaire_token` text;--> statement-breakpoint
ALTER TABLE `appointments` ADD `questionnaire_token_encrypted` text;--> statement-breakpoint
CREATE UNIQUE INDEX `appointments_questionnaire_token_unique` ON `appointments` (`questionnaire_token`);--> statement-breakpoint
ALTER TABLE `orders` ADD `portal_client_notes` text;