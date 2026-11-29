CREATE TABLE `equipment_bundles` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`branch_id` text NOT NULL,
	`name` text NOT NULL,
	`items_json` text DEFAULT '[]' NOT NULL,
	`notes` text,
	`created_by` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `staff`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `equipment_bundles_tenant_branch_idx` ON `equipment_bundles` (`tenant_id`,`branch_id`);--> statement-breakpoint
CREATE TABLE `equipment_maintenance` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`branch_id` text NOT NULL,
	`equipment_id` text NOT NULL,
	`rental_id` text,
	`kind` text NOT NULL,
	`description` text NOT NULL,
	`cost` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`lock_equipment` integer DEFAULT false NOT NULL,
	`completed_at` integer,
	`created_by` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`equipment_id`) REFERENCES `equipment`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`rental_id`) REFERENCES `equipment_rentals`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `staff`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `equipment_maintenance_equipment_idx` ON `equipment_maintenance` (`tenant_id`,`equipment_id`);--> statement-breakpoint
CREATE INDEX `equipment_maintenance_status_idx` ON `equipment_maintenance` (`tenant_id`,`status`);--> statement-breakpoint
CREATE TABLE `equipment_rental_files` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`rental_id` text NOT NULL,
	`kind` text NOT NULL,
	`storage_key` text NOT NULL,
	`uploaded_by` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`rental_id`) REFERENCES `equipment_rentals`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`uploaded_by`) REFERENCES `staff`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `equipment_rental_files_rental_idx` ON `equipment_rental_files` (`tenant_id`,`rental_id`);--> statement-breakpoint
ALTER TABLE `equipment` ADD `deposit_required` integer DEFAULT 0;--> statement-breakpoint
ALTER TABLE `equipment` ADD `purchase_price` integer DEFAULT 0;--> statement-breakpoint
ALTER TABLE `equipment` ADD `accessories` text;--> statement-breakpoint
ALTER TABLE `equipment_rentals` ADD `discount` integer DEFAULT 0;--> statement-breakpoint
UPDATE `equipment` SET `category` = 'body' WHERE `category` = 'camera';--> statement-breakpoint
UPDATE `equipment` SET `category` = 'lighting' WHERE `category` = 'light';--> statement-breakpoint
UPDATE `equipment` SET `category` = 'accessory' WHERE `category` = 'other';
