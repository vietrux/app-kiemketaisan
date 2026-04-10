ALTER TABLE `assets` ADD `user_name` text;--> statement-breakpoint
ALTER TABLE `assets` ADD `department` text;--> statement-breakpoint
ALTER TABLE `assets` ADD `location` text;--> statement-breakpoint
ALTER TABLE `assets` ADD `usage_status` text;--> statement-breakpoint
ALTER TABLE `assets` ADD `created_by` integer REFERENCES users(id);--> statement-breakpoint
ALTER TABLE `assets` ADD `is_empty` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX `assets_is_empty_idx` ON `assets` (`is_empty`);--> statement-breakpoint
CREATE INDEX `assets_created_by_idx` ON `assets` (`created_by`);
