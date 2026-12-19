ALTER TABLE `workspaces` ADD `created_by_user_id` text;--> statement-breakpoint
CREATE UNIQUE INDEX `workspaces_created_by` ON `workspaces` (`created_by_user_id`);