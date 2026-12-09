ALTER TABLE `commission_rules` ADD `staff_id` text REFERENCES staff(id);--> statement-breakpoint
CREATE INDEX `commission_rules_tenant_staff_idx` ON `commission_rules` (`tenant_id`,`staff_id`);