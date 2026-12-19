ALTER TABLE `workspaces` ADD `clerk_org_id` text;--> statement-breakpoint
CREATE UNIQUE INDEX `workspaces_clerk_org_id_unique` ON `workspaces` (`clerk_org_id`);