CREATE TABLE `license_contacts` (
	`id` text PRIMARY KEY NOT NULL,
	`key_id` text,
	`ho_ten` text DEFAULT '' NOT NULL,
	`email` text DEFAULT '' NOT NULL,
	`so_dien_thoai` text DEFAULT '' NOT NULL,
	`ten_studio` text DEFAULT '' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `license_devices` (
	`id` text PRIMARY KEY NOT NULL,
	`key_id` text NOT NULL,
	`hardware_id` text NOT NULL,
	`device_name` text DEFAULT '' NOT NULL,
	`first_seen_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`last_seen_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `license_devices_key_idx` ON `license_devices` (`key_id`);--> statement-breakpoint
CREATE TABLE `license_keys` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`plan` text DEFAULT 'lifetime' NOT NULL,
	`hwid` text NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`expires_at` integer,
	`note` text DEFAULT '' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `license_keys_code_unique` ON `license_keys` (`code`);--> statement-breakpoint
CREATE INDEX `license_keys_hwid_idx` ON `license_keys` (`hwid`);