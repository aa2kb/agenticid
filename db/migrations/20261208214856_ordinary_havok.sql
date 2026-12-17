-- Only an index is dropped and rebuilt (one workspace per person becomes up to three): no table or row changes.
-- void:allow-destructive
DROP INDEX `workspaces_created_by`;--> statement-breakpoint
CREATE INDEX `workspaces_created_by` ON `workspaces` (`created_by_user_id`);
