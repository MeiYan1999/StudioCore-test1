CREATE TABLE `equipment_rental_items` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`rental_id` text NOT NULL,
	`equipment_id` text NOT NULL,
	`daily_rate` integer DEFAULT 0 NOT NULL,
	`condition_in` text,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`rental_id`) REFERENCES `equipment_rentals`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`equipment_id`) REFERENCES `equipment`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `equipment_rental_items_rental_equipment_unique` ON `equipment_rental_items` (`rental_id`,`equipment_id`);--> statement-breakpoint
CREATE INDEX `equipment_rental_items_equipment_idx` ON `equipment_rental_items` (`tenant_id`,`equipment_id`);--> statement-breakpoint
CREATE TABLE `equipment_rentals` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`branch_id` text NOT NULL,
	`code` text NOT NULL,
	`customer_id` text,
	`customer_name` text NOT NULL,
	`customer_phone` text,
	`start_at` integer NOT NULL,
	`end_at` integer NOT NULL,
	`status` text DEFAULT 'reserved' NOT NULL,
	`rental_days` integer DEFAULT 1 NOT NULL,
	`total_amount` integer DEFAULT 0 NOT NULL,
	`deposit` integer DEFAULT 0 NOT NULL,
	`extra_fee` integer DEFAULT 0 NOT NULL,
	`checked_out_at` integer,
	`returned_at` integer,
	`notes` text,
	`created_by` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `staff`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `equipment_rentals_tenant_code_unique` ON `equipment_rentals` (`tenant_id`,`code`);--> statement-breakpoint
CREATE INDEX `equipment_rentals_tenant_status_idx` ON `equipment_rentals` (`tenant_id`,`status`,`start_at`);--> statement-breakpoint
ALTER TABLE `equipment` ADD `daily_rate` integer DEFAULT 0 NOT NULL;