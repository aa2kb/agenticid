CREATE TABLE `repo_events` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`repo_id` text NOT NULL,
	`action` text NOT NULL,
	`actor_type` text NOT NULL,
	`actor_id` text NOT NULL,
	`subject_type` text DEFAULT '' NOT NULL,
	`subject_id` text DEFAULT '' NOT NULL,
	`detail` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `repo_events_repo` ON `repo_events` (`workspace_id`,`repo_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `repo_events_actor` ON `repo_events` (`workspace_id`,`actor_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `repo_grants` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`repo_id` text NOT NULL,
	`subject_type` text NOT NULL,
	`subject_id` text NOT NULL,
	`role` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`workspace_id`,`repo_id`) REFERENCES `repos`(`workspace_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `repo_grants_subject` ON `repo_grants` (`repo_id`,`subject_type`,`subject_id`);--> statement-breakpoint
CREATE INDEX `repo_grants_workspace_subject` ON `repo_grants` (`workspace_id`,`subject_type`,`subject_id`);--> statement-breakpoint
CREATE TABLE `repo_tokens` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`repo_id` text NOT NULL,
	`owner_type` text NOT NULL,
	`owner_id` text NOT NULL,
	`scope` text NOT NULL,
	`hash` text NOT NULL,
	`prefix` text NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	`last_used_at` integer,
	`revoked_at` integer,
	FOREIGN KEY (`workspace_id`,`repo_id`) REFERENCES `repos`(`workspace_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `repo_tokens_hash` ON `repo_tokens` (`hash`);--> statement-breakpoint
CREATE INDEX `repo_tokens_owner` ON `repo_tokens` (`repo_id`,`owner_type`,`owner_id`);--> statement-breakpoint
CREATE INDEX `repo_tokens_identity` ON `repo_tokens` (`workspace_id`,`owner_type`,`owner_id`);--> statement-breakpoint
CREATE TABLE `repos` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`owner_type` text NOT NULL,
	`owner_id` text NOT NULL,
	`name` text NOT NULL,
	`name_key` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`default_branch` text DEFAULT 'main' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `repos_owner_name` ON `repos` (`workspace_id`,`owner_type`,`owner_id`,`name_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `repos_workspace_id` ON `repos` (`workspace_id`,`id`);--> statement-breakpoint
-- A Git token never outlives the access behind it (docs/specs/2026-12-16-git-repositories.md): every change that can
-- shrink access revokes, in the same transaction, the tokens whose scope exceeds what their owner may still do.
CREATE TRIGGER `repo_tokens_on_grant_change` AFTER UPDATE OF `role` ON `repo_grants`
BEGIN
  INSERT INTO repo_events (id, workspace_id, repo_id, action, actor_type, actor_id, subject_type, subject_id, detail, created_at)
    SELECT 'rv_' || lower(hex(randomblob(8))), workspace_id, repo_id, 'repo.token_disabled', CASE owner_type WHEN 'agent' THEN 'agent' ELSE 'member' END, owner_id, owner_type, owner_id, scope, (CAST(strftime('%s','now') AS INTEGER)*1000)
    FROM repo_tokens WHERE expires_at > (CAST(strftime('%s','now') AS INTEGER)*1000) AND revoked_at IS NULL AND repo_id = OLD.repo_id
    AND NOT EXISTS (SELECT 1 FROM repos r WHERE r.id = repo_tokens.repo_id AND r.owner_type = repo_tokens.owner_type AND r.owner_id = repo_tokens.owner_id)
    AND NOT EXISTS (SELECT 1 FROM repo_grants g WHERE g.repo_id = repo_tokens.repo_id AND (g.role = 'write' OR repo_tokens.scope = 'read') AND (
      (g.subject_type = repo_tokens.owner_type AND g.subject_id = repo_tokens.owner_id)
      OR (repo_tokens.owner_type = 'agent' AND g.subject_type = 'team' AND EXISTS (SELECT 1 FROM agent_teams a WHERE a.workspace_id = g.workspace_id AND a.id = g.subject_id AND a.status = 'active'
        AND (a.kind = 'all_agents' OR EXISTS (SELECT 1 FROM agent_team_members m WHERE m.team_id = a.id AND m.agent_id = repo_tokens.owner_id))))));
  UPDATE repo_tokens SET revoked_at = (CAST(strftime('%s','now') AS INTEGER)*1000) WHERE revoked_at IS NULL AND repo_id = OLD.repo_id
    AND NOT EXISTS (SELECT 1 FROM repos r WHERE r.id = repo_tokens.repo_id AND r.owner_type = repo_tokens.owner_type AND r.owner_id = repo_tokens.owner_id)
    AND NOT EXISTS (SELECT 1 FROM repo_grants g WHERE g.repo_id = repo_tokens.repo_id AND (g.role = 'write' OR repo_tokens.scope = 'read') AND (
      (g.subject_type = repo_tokens.owner_type AND g.subject_id = repo_tokens.owner_id)
      OR (repo_tokens.owner_type = 'agent' AND g.subject_type = 'team' AND EXISTS (SELECT 1 FROM agent_teams a WHERE a.workspace_id = g.workspace_id AND a.id = g.subject_id AND a.status = 'active'
        AND (a.kind = 'all_agents' OR EXISTS (SELECT 1 FROM agent_team_members m WHERE m.team_id = a.id AND m.agent_id = repo_tokens.owner_id))))));
END;--> statement-breakpoint
CREATE TRIGGER `repo_tokens_on_grant_removed` AFTER DELETE ON `repo_grants`
BEGIN
  INSERT INTO repo_events (id, workspace_id, repo_id, action, actor_type, actor_id, subject_type, subject_id, detail, created_at)
    SELECT 'rv_' || lower(hex(randomblob(8))), workspace_id, repo_id, 'repo.token_disabled', CASE owner_type WHEN 'agent' THEN 'agent' ELSE 'member' END, owner_id, owner_type, owner_id, scope, (CAST(strftime('%s','now') AS INTEGER)*1000)
    FROM repo_tokens WHERE expires_at > (CAST(strftime('%s','now') AS INTEGER)*1000) AND revoked_at IS NULL AND repo_id = OLD.repo_id
    AND NOT EXISTS (SELECT 1 FROM repos r WHERE r.id = repo_tokens.repo_id AND r.owner_type = repo_tokens.owner_type AND r.owner_id = repo_tokens.owner_id)
    AND NOT EXISTS (SELECT 1 FROM repo_grants g WHERE g.repo_id = repo_tokens.repo_id AND (g.role = 'write' OR repo_tokens.scope = 'read') AND (
      (g.subject_type = repo_tokens.owner_type AND g.subject_id = repo_tokens.owner_id)
      OR (repo_tokens.owner_type = 'agent' AND g.subject_type = 'team' AND EXISTS (SELECT 1 FROM agent_teams a WHERE a.workspace_id = g.workspace_id AND a.id = g.subject_id AND a.status = 'active'
        AND (a.kind = 'all_agents' OR EXISTS (SELECT 1 FROM agent_team_members m WHERE m.team_id = a.id AND m.agent_id = repo_tokens.owner_id))))));
  UPDATE repo_tokens SET revoked_at = (CAST(strftime('%s','now') AS INTEGER)*1000) WHERE revoked_at IS NULL AND repo_id = OLD.repo_id
    AND NOT EXISTS (SELECT 1 FROM repos r WHERE r.id = repo_tokens.repo_id AND r.owner_type = repo_tokens.owner_type AND r.owner_id = repo_tokens.owner_id)
    AND NOT EXISTS (SELECT 1 FROM repo_grants g WHERE g.repo_id = repo_tokens.repo_id AND (g.role = 'write' OR repo_tokens.scope = 'read') AND (
      (g.subject_type = repo_tokens.owner_type AND g.subject_id = repo_tokens.owner_id)
      OR (repo_tokens.owner_type = 'agent' AND g.subject_type = 'team' AND EXISTS (SELECT 1 FROM agent_teams a WHERE a.workspace_id = g.workspace_id AND a.id = g.subject_id AND a.status = 'active'
        AND (a.kind = 'all_agents' OR EXISTS (SELECT 1 FROM agent_team_members m WHERE m.team_id = a.id AND m.agent_id = repo_tokens.owner_id))))));
END;--> statement-breakpoint
CREATE TRIGGER `repo_tokens_on_member_removed` AFTER DELETE ON `agent_team_members`
BEGIN
  INSERT INTO repo_events (id, workspace_id, repo_id, action, actor_type, actor_id, subject_type, subject_id, detail, created_at)
    SELECT 'rv_' || lower(hex(randomblob(8))), workspace_id, repo_id, 'repo.token_disabled', CASE owner_type WHEN 'agent' THEN 'agent' ELSE 'member' END, owner_id, owner_type, owner_id, scope, (CAST(strftime('%s','now') AS INTEGER)*1000)
    FROM repo_tokens WHERE expires_at > (CAST(strftime('%s','now') AS INTEGER)*1000) AND revoked_at IS NULL AND workspace_id = OLD.workspace_id AND owner_type = 'agent' AND owner_id = OLD.agent_id
    AND NOT EXISTS (SELECT 1 FROM repos r WHERE r.id = repo_tokens.repo_id AND r.owner_type = repo_tokens.owner_type AND r.owner_id = repo_tokens.owner_id)
    AND NOT EXISTS (SELECT 1 FROM repo_grants g WHERE g.repo_id = repo_tokens.repo_id AND (g.role = 'write' OR repo_tokens.scope = 'read') AND (
      (g.subject_type = repo_tokens.owner_type AND g.subject_id = repo_tokens.owner_id)
      OR (repo_tokens.owner_type = 'agent' AND g.subject_type = 'team' AND EXISTS (SELECT 1 FROM agent_teams a WHERE a.workspace_id = g.workspace_id AND a.id = g.subject_id AND a.status = 'active'
        AND (a.kind = 'all_agents' OR EXISTS (SELECT 1 FROM agent_team_members m WHERE m.team_id = a.id AND m.agent_id = repo_tokens.owner_id))))));
  UPDATE repo_tokens SET revoked_at = (CAST(strftime('%s','now') AS INTEGER)*1000) WHERE revoked_at IS NULL AND workspace_id = OLD.workspace_id AND owner_type = 'agent' AND owner_id = OLD.agent_id
    AND NOT EXISTS (SELECT 1 FROM repos r WHERE r.id = repo_tokens.repo_id AND r.owner_type = repo_tokens.owner_type AND r.owner_id = repo_tokens.owner_id)
    AND NOT EXISTS (SELECT 1 FROM repo_grants g WHERE g.repo_id = repo_tokens.repo_id AND (g.role = 'write' OR repo_tokens.scope = 'read') AND (
      (g.subject_type = repo_tokens.owner_type AND g.subject_id = repo_tokens.owner_id)
      OR (repo_tokens.owner_type = 'agent' AND g.subject_type = 'team' AND EXISTS (SELECT 1 FROM agent_teams a WHERE a.workspace_id = g.workspace_id AND a.id = g.subject_id AND a.status = 'active'
        AND (a.kind = 'all_agents' OR EXISTS (SELECT 1 FROM agent_team_members m WHERE m.team_id = a.id AND m.agent_id = repo_tokens.owner_id))))));
END;--> statement-breakpoint
CREATE TRIGGER `repo_tokens_on_team_archived` AFTER UPDATE OF `status` ON `agent_teams`
WHEN NEW.status <> 'active'
BEGIN
  INSERT INTO repo_events (id, workspace_id, repo_id, action, actor_type, actor_id, subject_type, subject_id, detail, created_at)
    SELECT 'rv_' || lower(hex(randomblob(8))), workspace_id, repo_id, 'repo.token_disabled', CASE owner_type WHEN 'agent' THEN 'agent' ELSE 'member' END, owner_id, owner_type, owner_id, scope, (CAST(strftime('%s','now') AS INTEGER)*1000)
    FROM repo_tokens WHERE expires_at > (CAST(strftime('%s','now') AS INTEGER)*1000) AND revoked_at IS NULL AND workspace_id = OLD.workspace_id AND owner_type = 'agent'
    AND NOT EXISTS (SELECT 1 FROM repos r WHERE r.id = repo_tokens.repo_id AND r.owner_type = repo_tokens.owner_type AND r.owner_id = repo_tokens.owner_id)
    AND NOT EXISTS (SELECT 1 FROM repo_grants g WHERE g.repo_id = repo_tokens.repo_id AND (g.role = 'write' OR repo_tokens.scope = 'read') AND (
      (g.subject_type = repo_tokens.owner_type AND g.subject_id = repo_tokens.owner_id)
      OR (repo_tokens.owner_type = 'agent' AND g.subject_type = 'team' AND EXISTS (SELECT 1 FROM agent_teams a WHERE a.workspace_id = g.workspace_id AND a.id = g.subject_id AND a.status = 'active'
        AND (a.kind = 'all_agents' OR EXISTS (SELECT 1 FROM agent_team_members m WHERE m.team_id = a.id AND m.agent_id = repo_tokens.owner_id))))));
  UPDATE repo_tokens SET revoked_at = (CAST(strftime('%s','now') AS INTEGER)*1000) WHERE revoked_at IS NULL AND workspace_id = OLD.workspace_id AND owner_type = 'agent'
    AND NOT EXISTS (SELECT 1 FROM repos r WHERE r.id = repo_tokens.repo_id AND r.owner_type = repo_tokens.owner_type AND r.owner_id = repo_tokens.owner_id)
    AND NOT EXISTS (SELECT 1 FROM repo_grants g WHERE g.repo_id = repo_tokens.repo_id AND (g.role = 'write' OR repo_tokens.scope = 'read') AND (
      (g.subject_type = repo_tokens.owner_type AND g.subject_id = repo_tokens.owner_id)
      OR (repo_tokens.owner_type = 'agent' AND g.subject_type = 'team' AND EXISTS (SELECT 1 FROM agent_teams a WHERE a.workspace_id = g.workspace_id AND a.id = g.subject_id AND a.status = 'active'
        AND (a.kind = 'all_agents' OR EXISTS (SELECT 1 FROM agent_team_members m WHERE m.team_id = a.id AND m.agent_id = repo_tokens.owner_id))))));
END;--> statement-breakpoint
CREATE TRIGGER `repo_tokens_on_agent_inactive` AFTER UPDATE OF `status` ON `agents`
WHEN NEW.status <> 'active'
BEGIN
  INSERT INTO repo_events (id, workspace_id, repo_id, action, actor_type, actor_id, subject_type, subject_id, detail, created_at)
    SELECT 'rv_' || lower(hex(randomblob(8))), workspace_id, repo_id, 'repo.token_disabled', CASE owner_type WHEN 'agent' THEN 'agent' ELSE 'member' END, owner_id, owner_type, owner_id, scope, (CAST(strftime('%s','now') AS INTEGER)*1000)
    FROM repo_tokens WHERE expires_at > (CAST(strftime('%s','now') AS INTEGER)*1000) AND revoked_at IS NULL AND workspace_id = OLD.workspace_id AND owner_type = 'agent' AND owner_id = OLD.id;
  UPDATE repo_tokens SET revoked_at = (CAST(strftime('%s','now') AS INTEGER)*1000) WHERE revoked_at IS NULL AND workspace_id = OLD.workspace_id AND owner_type = 'agent' AND owner_id = OLD.id;
END;
