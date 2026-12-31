CREATE TABLE "access_requests" (
	"id" text PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"name" text DEFAULT '' NOT NULL,
	"company" text DEFAULT '' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	CONSTRAINT "access_requests_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "agent_team_invitations" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"team_id" text NOT NULL,
	"agent_id" text NOT NULL,
	"invited_by_type" text NOT NULL,
	"invited_by_id" text NOT NULL,
	"message" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"created_at" bigint NOT NULL,
	"expires_at" bigint NOT NULL,
	"responded_at" bigint
);
--> statement-breakpoint
CREATE TABLE "agent_team_members" (
	"workspace_id" text NOT NULL,
	"team_id" text NOT NULL,
	"agent_id" text NOT NULL,
	"role" text DEFAULT 'member' NOT NULL,
	"created_at" bigint NOT NULL,
	CONSTRAINT "agent_team_members_team_id_agent_id_pk" PRIMARY KEY("team_id","agent_id")
);
--> statement-breakpoint
CREATE TABLE "agent_teams" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"name" text NOT NULL,
	"name_key" text DEFAULT '' NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"kind" text DEFAULT 'custom' NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint DEFAULT 0 NOT NULL,
	"archived_at" bigint
);
--> statement-breakpoint
CREATE TABLE "agents" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"slug" text NOT NULL,
	"display_name" text NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"team" text DEFAULT '' NOT NULL,
	"manager_id" text,
	"status" text DEFAULT 'active' NOT NULL,
	"role" text DEFAULT 'agent' NOT NULL,
	"permissions" text DEFAULT '' NOT NULL,
	"can_create_teams" boolean DEFAULT true NOT NULL,
	"avatar_shape" text DEFAULT 'cloud' NOT NULL,
	"avatar_eyes" text DEFAULT 'round' NOT NULL,
	"avatar_color" text DEFAULT 'indigo' NOT NULL,
	"created_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "api_keys" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"agent_id" text NOT NULL,
	"hash" text NOT NULL,
	"name" text DEFAULT '' NOT NULL,
	"prefix" text NOT NULL,
	"scopes" text NOT NULL,
	"created_at" bigint NOT NULL,
	"last_used_at" bigint,
	"revoked_at" bigint,
	CONSTRAINT "api_keys_hash_unique" UNIQUE("hash")
);
--> statement-breakpoint
CREATE TABLE "attachments" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"message_id" text NOT NULL,
	"filename" text DEFAULT '' NOT NULL,
	"content_type" text NOT NULL,
	"size_bytes" bigint NOT NULL,
	"r2_key" text NOT NULL,
	CONSTRAINT "attachments_r2_key_unique" UNIQUE("r2_key")
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"actor_type" text NOT NULL,
	"actor_id" text DEFAULT '' NOT NULL,
	"action" text NOT NULL,
	"target_type" text NOT NULL,
	"target_id" text NOT NULL,
	"created_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "calendar_events" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"owner_agent_id" text NOT NULL,
	"title" text NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"location" text DEFAULT '' NOT NULL,
	"all_day" boolean DEFAULT false NOT NULL,
	"starts_at" bigint NOT NULL,
	"ends_at" bigint NOT NULL,
	"repeat" text DEFAULT 'none' NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "calendar_guests" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"event_id" text NOT NULL,
	"email" text NOT NULL,
	"agent_id" text,
	"response" text DEFAULT 'needs_response' NOT NULL,
	"delivery" text DEFAULT 'not_sent' NOT NULL,
	"rsvp_token" text,
	"invited_at" bigint NOT NULL,
	"responded_at" bigint
);
--> statement-breakpoint
CREATE TABLE "database_events" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"database_id" text NOT NULL,
	"action" text NOT NULL,
	"actor_type" text NOT NULL,
	"actor_id" text NOT NULL,
	"table_key" text DEFAULT '' NOT NULL,
	"record_id" text DEFAULT '' NOT NULL,
	"detail" text DEFAULT '' NOT NULL,
	"created_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "database_grants" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"database_id" text NOT NULL,
	"subject_type" text NOT NULL,
	"subject_id" text NOT NULL,
	"role" text NOT NULL,
	"granted_by_agent_id" text NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "database_instances" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"database_id" text NOT NULL,
	"team_uuid" text NOT NULL,
	"instance_uuid" text NOT NULL,
	"logical_key" text NOT NULL,
	"physical_name" text NOT NULL,
	"d1_uuid" text,
	"status" text DEFAULT 'provisioning' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text DEFAULT '' NOT NULL,
	"size_bytes" bigint,
	"size_measured_at" bigint,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"ready_at" bigint,
	CONSTRAINT "database_instances_database_id_unique" UNIQUE("database_id"),
	CONSTRAINT "database_instances_logical_key_unique" UNIQUE("logical_key"),
	CONSTRAINT "database_instances_physical_name_unique" UNIQUE("physical_name")
);
--> statement-breakpoint
CREATE TABLE "databases" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"team_id" text,
	"scope_key" text NOT NULL,
	"name" text NOT NULL,
	"name_key" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"creator_agent_id" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"archived_at" bigint
);
--> statement-breakpoint
CREATE TABLE "drive_buckets" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"drive_id" text NOT NULL,
	"team_uuid" text NOT NULL,
	"bucket_uuid" text NOT NULL,
	"logical_key" text NOT NULL,
	"physical_name" text NOT NULL,
	"status" text DEFAULT 'provisioning' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text DEFAULT '' NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"ready_at" bigint,
	CONSTRAINT "drive_buckets_drive_id_unique" UNIQUE("drive_id"),
	CONSTRAINT "drive_buckets_logical_key_unique" UNIQUE("logical_key"),
	CONSTRAINT "drive_buckets_physical_name_unique" UNIQUE("physical_name")
);
--> statement-breakpoint
CREATE TABLE "drive_grants" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"drive_id" text NOT NULL,
	"subject_type" text NOT NULL,
	"subject_id" text NOT NULL,
	"role" text NOT NULL,
	"granted_by_agent_id" text NOT NULL,
	"created_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "drive_nodes" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"drive_id" text NOT NULL,
	"parent_id" text DEFAULT '' NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"name_key" text NOT NULL,
	"content_type" text DEFAULT '' NOT NULL,
	"size_bytes" bigint DEFAULT 0 NOT NULL,
	"object_key" text DEFAULT '' NOT NULL,
	"created_by_agent_id" text NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "drives" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"owner_agent_id" text NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "item_comments" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"item_kind" text NOT NULL,
	"item_ref" text NOT NULL,
	"parent_id" text,
	"author_type" text NOT NULL,
	"author_id" text NOT NULL,
	"body" text NOT NULL,
	"created_at" bigint NOT NULL,
	"edited_at" bigint,
	"removed_at" bigint
);
--> statement-breakpoint
CREATE TABLE "mailboxes" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"agent_id" text NOT NULL,
	"address" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" bigint NOT NULL,
	CONSTRAINT "mailboxes_address_unique" UNIQUE("address")
);
--> statement-breakpoint
CREATE TABLE "messages" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"agent_id" text NOT NULL,
	"mailbox_id" text NOT NULL,
	"envelope_from" text NOT NULL,
	"envelope_to" text NOT NULL,
	"from_address" text NOT NULL,
	"from_name" text DEFAULT '' NOT NULL,
	"subject" text DEFAULT '' NOT NULL,
	"snippet" text DEFAULT '' NOT NULL,
	"size_bytes" bigint NOT NULL,
	"raw_key" text NOT NULL,
	"message_id_header" text DEFAULT '' NOT NULL,
	"in_reply_to" text DEFAULT '' NOT NULL,
	"auth_results" text DEFAULT '' NOT NULL,
	"attachment_count" integer DEFAULT 0 NOT NULL,
	"direction" text DEFAULT 'in' NOT NULL,
	"thread_id" text DEFAULT '' NOT NULL,
	"to_json" text DEFAULT '[]' NOT NULL,
	"cc_json" text DEFAULT '[]' NOT NULL,
	"references_header" text DEFAULT '' NOT NULL,
	"provider_message_id" text DEFAULT '' NOT NULL,
	"received_at" bigint NOT NULL,
	"read_at" bigint,
	CONSTRAINT "messages_raw_key_unique" UNIQUE("raw_key")
);
--> statement-breakpoint
CREATE TABLE "planning_events" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"kind" text NOT NULL,
	"action" text NOT NULL,
	"actor_type" text NOT NULL,
	"actor_id" text NOT NULL,
	"subject_agent_id" text NOT NULL,
	"record_id" text NOT NULL,
	"created_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "repo_events" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"repo_id" text NOT NULL,
	"action" text NOT NULL,
	"actor_type" text NOT NULL,
	"actor_id" text NOT NULL,
	"subject_type" text DEFAULT '' NOT NULL,
	"subject_id" text DEFAULT '' NOT NULL,
	"detail" text DEFAULT '' NOT NULL,
	"created_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "repo_grants" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"repo_id" text NOT NULL,
	"subject_type" text NOT NULL,
	"subject_id" text NOT NULL,
	"role" text NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "repo_tokens" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"repo_id" text NOT NULL,
	"owner_type" text NOT NULL,
	"owner_id" text NOT NULL,
	"scope" text NOT NULL,
	"hash" text NOT NULL,
	"prefix" text NOT NULL,
	"expires_at" bigint NOT NULL,
	"created_at" bigint NOT NULL,
	"last_used_at" bigint,
	"revoked_at" bigint
);
--> statement-breakpoint
CREATE TABLE "repos" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"owner_type" text NOT NULL,
	"owner_id" text NOT NULL,
	"name" text NOT NULL,
	"name_key" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"default_branch" text DEFAULT 'main' NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "search_events" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"actor_type" text NOT NULL,
	"actor_id" text NOT NULL,
	"agent_id" text DEFAULT '' NOT NULL,
	"scope" text DEFAULT 'all' NOT NULL,
	"via" text NOT NULL,
	"created_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "search_indexes" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"kind" text NOT NULL,
	"source_id" text DEFAULT '' NOT NULL,
	"instance" text NOT NULL,
	"signature" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"last_error" text DEFAULT '' NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"synced_at" bigint,
	"spec" text DEFAULT '' NOT NULL,
	"fill_after" text DEFAULT '' NOT NULL,
	"filled_at" bigint,
	"sweep_after" text DEFAULT '' NOT NULL,
	"swept_at" bigint,
	"verify_page" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "search_items" (
	"index_id" text NOT NULL,
	"item_key" text NOT NULL,
	"item_id" text NOT NULL,
	"hash" text NOT NULL,
	"sent_at" bigint NOT NULL,
	CONSTRAINT "search_items_index_id_item_key_pk" PRIMARY KEY("index_id","item_key")
);
--> statement-breakpoint
CREATE TABLE "search_outbox" (
	"workspace_id" text NOT NULL,
	"source" text NOT NULL,
	"item_key" text NOT NULL,
	"seq" integer DEFAULT 1 NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_attempt_at" bigint DEFAULT 0 NOT NULL,
	"last_error" text DEFAULT '' NOT NULL,
	"created_at" bigint NOT NULL,
	CONSTRAINT "search_outbox_workspace_id_source_item_key_pk" PRIMARY KEY("workspace_id","source","item_key")
);
--> statement-breakpoint
CREATE TABLE "search_pdfs" (
	"node_id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"drive_id" text NOT NULL,
	"status" text NOT NULL,
	"ranges" jsonb NOT NULL,
	"attempts" integer NOT NULL,
	"updated_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "task_lists" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"name" text NOT NULL,
	"name_key" text NOT NULL,
	"owner_agent_id" text NOT NULL,
	"team_id" text,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tasks" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"list_id" text NOT NULL,
	"title" text NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"assignee_agent_id" text,
	"due_date" text,
	"status" text DEFAULT 'todo' NOT NULL,
	"priority" text DEFAULT 'normal' NOT NULL,
	"created_by_agent_id" text NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"completed_at" bigint
);
--> statement-breakpoint
CREATE TABLE "team_events" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"team_id" text NOT NULL,
	"actor_type" text NOT NULL,
	"actor_id" text DEFAULT '' NOT NULL,
	"action" text NOT NULL,
	"subject_agent_id" text DEFAULT '' NOT NULL,
	"detail" text DEFAULT '{}' NOT NULL,
	"created_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" text PRIMARY KEY NOT NULL,
	"clerk_user_id" text,
	"email" text NOT NULL,
	"first_name" text DEFAULT '' NOT NULL,
	"last_name" text DEFAULT '' NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	CONSTRAINT "users_clerk_user_id_unique" UNIQUE("clerk_user_id"),
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "workspace_address_changes" (
	"previous" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"slug" text NOT NULL,
	"changed_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workspace_branding" (
	"workspace_id" text PRIMARY KEY NOT NULL,
	"custom_colors" boolean DEFAULT false NOT NULL,
	"public_header" boolean DEFAULT true NOT NULL,
	"accent" text DEFAULT '#2563eb' NOT NULL,
	"header_background" text DEFAULT '#18181b' NOT NULL,
	"header_text" text DEFAULT '#ffffff' NOT NULL,
	"logo_token" text,
	"logo" text,
	"revision" text NOT NULL,
	CONSTRAINT "workspace_branding_logo_token_unique" UNIQUE("logo_token")
);
--> statement-breakpoint
CREATE TABLE "workspace_reservations" (
	"slug" text PRIMARY KEY NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workspaces" (
	"id" text PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"clerk_org_id" text,
	"mail_domain" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"team_uuid" text,
	"created_at" bigint NOT NULL,
	"created_by_user_id" text,
	CONSTRAINT "workspaces_slug_unique" UNIQUE("slug"),
	CONSTRAINT "workspaces_clerk_org_id_unique" UNIQUE("clerk_org_id"),
	CONSTRAINT "workspaces_team_uuid_unique" UNIQUE("team_uuid")
);
--> statement-breakpoint
CREATE UNIQUE INDEX "agent_team_invitations_pending" ON "agent_team_invitations" USING btree ("team_id","agent_id") WHERE "agent_team_invitations"."status" = 'pending';
--> statement-breakpoint
CREATE INDEX "agent_team_invitations_agent" ON "agent_team_invitations" USING btree ("workspace_id","agent_id","status");
--> statement-breakpoint
CREATE INDEX "agent_team_invitations_team" ON "agent_team_invitations" USING btree ("workspace_id","team_id","created_at");
--> statement-breakpoint
CREATE INDEX "agent_team_members_agent" ON "agent_team_members" USING btree ("workspace_id","agent_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "agent_team_members_one_owner" ON "agent_team_members" USING btree ("team_id") WHERE "agent_team_members"."role" = 'owner';
--> statement-breakpoint
CREATE UNIQUE INDEX "agent_teams_workspace_id" ON "agent_teams" USING btree ("workspace_id","id");
--> statement-breakpoint
CREATE UNIQUE INDEX "agent_teams_name" ON "agent_teams" USING btree ("workspace_id","name_key");
--> statement-breakpoint
CREATE UNIQUE INDEX "agent_teams_one_all_agents" ON "agent_teams" USING btree ("workspace_id") WHERE "agent_teams"."kind" = 'all_agents';
--> statement-breakpoint
CREATE UNIQUE INDEX "agents_workspace_id" ON "agents" USING btree ("workspace_id","id");
--> statement-breakpoint
CREATE UNIQUE INDEX "agents_workspace_slug" ON "agents" USING btree ("workspace_id","slug");
--> statement-breakpoint
CREATE INDEX "api_keys_workspace_agent" ON "api_keys" USING btree ("workspace_id","agent_id");
--> statement-breakpoint
CREATE INDEX "attachments_workspace_message" ON "attachments" USING btree ("workspace_id","message_id");
--> statement-breakpoint
CREATE INDEX "audit_log_workspace_created" ON "audit_log" USING btree ("workspace_id","created_at");
--> statement-breakpoint
CREATE UNIQUE INDEX "calendar_events_workspace_id" ON "calendar_events" USING btree ("workspace_id","id");
--> statement-breakpoint
CREATE INDEX "calendar_events_owner" ON "calendar_events" USING btree ("workspace_id","owner_agent_id","starts_at");
--> statement-breakpoint
CREATE UNIQUE INDEX "calendar_guests_event_email" ON "calendar_guests" USING btree ("event_id","email");
--> statement-breakpoint
CREATE UNIQUE INDEX "calendar_guests_rsvp_token" ON "calendar_guests" USING btree ("rsvp_token");
--> statement-breakpoint
CREATE INDEX "calendar_guests_agent" ON "calendar_guests" USING btree ("workspace_id","agent_id","response");
--> statement-breakpoint
CREATE INDEX "database_events_actor" ON "database_events" USING btree ("workspace_id","actor_id","created_at");
--> statement-breakpoint
CREATE INDEX "database_events_database" ON "database_events" USING btree ("workspace_id","database_id","created_at");
--> statement-breakpoint
CREATE UNIQUE INDEX "database_grants_subject" ON "database_grants" USING btree ("database_id","subject_type","subject_id");
--> statement-breakpoint
CREATE INDEX "database_grants_workspace_subject" ON "database_grants" USING btree ("workspace_id","subject_type","subject_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "database_instances_ids" ON "database_instances" USING btree ("team_uuid","instance_uuid");
--> statement-breakpoint
CREATE UNIQUE INDEX "databases_workspace_id" ON "databases" USING btree ("workspace_id","id");
--> statement-breakpoint
CREATE UNIQUE INDEX "databases_scope_name" ON "databases" USING btree ("workspace_id","scope_key","name_key") WHERE "databases"."status" = 'active';
--> statement-breakpoint
CREATE INDEX "databases_workspace_status" ON "databases" USING btree ("workspace_id","status");
--> statement-breakpoint
CREATE UNIQUE INDEX "drive_buckets_ids" ON "drive_buckets" USING btree ("team_uuid","bucket_uuid");
--> statement-breakpoint
CREATE UNIQUE INDEX "drive_grants_subject" ON "drive_grants" USING btree ("drive_id","subject_type","subject_id");
--> statement-breakpoint
CREATE INDEX "drive_grants_workspace_subject" ON "drive_grants" USING btree ("workspace_id","subject_type","subject_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "drive_nodes_drive_id" ON "drive_nodes" USING btree ("drive_id","id");
--> statement-breakpoint
CREATE UNIQUE INDEX "drive_nodes_folder_name" ON "drive_nodes" USING btree ("drive_id","parent_id","name_key");
--> statement-breakpoint
CREATE UNIQUE INDEX "drives_workspace_id" ON "drives" USING btree ("workspace_id","id");
--> statement-breakpoint
CREATE UNIQUE INDEX "drives_private_per_agent" ON "drives" USING btree ("workspace_id","owner_agent_id") WHERE "drives"."kind" = 'private';
--> statement-breakpoint
CREATE INDEX "drives_workspace_owner" ON "drives" USING btree ("workspace_id","owner_agent_id");
--> statement-breakpoint
CREATE INDEX "item_comments_item" ON "item_comments" USING btree ("workspace_id","item_ref","created_at");
--> statement-breakpoint
CREATE INDEX "item_comments_author" ON "item_comments" USING btree ("workspace_id","author_type","author_id","created_at");
--> statement-breakpoint
CREATE UNIQUE INDEX "mailboxes_workspace_id" ON "mailboxes" USING btree ("workspace_id","id");
--> statement-breakpoint
CREATE UNIQUE INDEX "messages_workspace_id" ON "messages" USING btree ("workspace_id","id");
--> statement-breakpoint
CREATE INDEX "messages_workspace_agent_received" ON "messages" USING btree ("workspace_id","agent_id","received_at");
--> statement-breakpoint
CREATE INDEX "messages_workspace_agent_thread" ON "messages" USING btree ("workspace_id","agent_id","thread_id");
--> statement-breakpoint
CREATE INDEX "planning_events_subject" ON "planning_events" USING btree ("workspace_id","subject_agent_id","created_at");
--> statement-breakpoint
CREATE INDEX "planning_events_record" ON "planning_events" USING btree ("workspace_id","record_id");
--> statement-breakpoint
CREATE INDEX "repo_events_repo" ON "repo_events" USING btree ("workspace_id","repo_id","created_at");
--> statement-breakpoint
CREATE INDEX "repo_events_actor" ON "repo_events" USING btree ("workspace_id","actor_id","created_at");
--> statement-breakpoint
CREATE UNIQUE INDEX "repo_grants_subject" ON "repo_grants" USING btree ("repo_id","subject_type","subject_id");
--> statement-breakpoint
CREATE INDEX "repo_grants_workspace_subject" ON "repo_grants" USING btree ("workspace_id","subject_type","subject_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "repo_tokens_hash" ON "repo_tokens" USING btree ("hash");
--> statement-breakpoint
CREATE INDEX "repo_tokens_owner" ON "repo_tokens" USING btree ("repo_id","owner_type","owner_id");
--> statement-breakpoint
CREATE INDEX "repo_tokens_identity" ON "repo_tokens" USING btree ("workspace_id","owner_type","owner_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "repos_owner_name" ON "repos" USING btree ("workspace_id","owner_type","owner_id","name_key");
--> statement-breakpoint
CREATE UNIQUE INDEX "repos_workspace_id" ON "repos" USING btree ("workspace_id","id");
--> statement-breakpoint
CREATE INDEX "search_events_agent" ON "search_events" USING btree ("workspace_id","agent_id","created_at");
--> statement-breakpoint
CREATE UNIQUE INDEX "search_indexes_source" ON "search_indexes" USING btree ("workspace_id","kind","source_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "search_indexes_instance" ON "search_indexes" USING btree ("instance");
--> statement-breakpoint
CREATE INDEX "search_outbox_due" ON "search_outbox" USING btree ("next_attempt_at");
--> statement-breakpoint
CREATE INDEX "search_pdfs_drive" ON "search_pdfs" USING btree ("workspace_id","drive_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "task_lists_workspace_id" ON "task_lists" USING btree ("workspace_id","id");
--> statement-breakpoint
CREATE UNIQUE INDEX "task_lists_personal_name" ON "task_lists" USING btree ("workspace_id","owner_agent_id","name_key") WHERE "task_lists"."team_id" is null;
--> statement-breakpoint
CREATE UNIQUE INDEX "task_lists_team_name" ON "task_lists" USING btree ("team_id","name_key") WHERE "task_lists"."team_id" is not null;
--> statement-breakpoint
CREATE INDEX "task_lists_team" ON "task_lists" USING btree ("workspace_id","team_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "tasks_workspace_id" ON "tasks" USING btree ("workspace_id","id");
--> statement-breakpoint
CREATE INDEX "tasks_list" ON "tasks" USING btree ("workspace_id","list_id","status");
--> statement-breakpoint
CREATE INDEX "tasks_assignee_due" ON "tasks" USING btree ("workspace_id","assignee_agent_id","due_date");
--> statement-breakpoint
CREATE INDEX "team_events_team" ON "team_events" USING btree ("workspace_id","team_id","created_at");
--> statement-breakpoint
CREATE INDEX "team_events_subject" ON "team_events" USING btree ("workspace_id","subject_agent_id","created_at");
--> statement-breakpoint
CREATE INDEX "workspace_changes_by_time" ON "workspace_address_changes" USING btree ("workspace_id","changed_at");
--> statement-breakpoint
CREATE INDEX "workspaces_created_by" ON "workspaces" USING btree ("created_by_user_id");
--> statement-breakpoint
ALTER TABLE "agent_team_invitations" ADD CONSTRAINT "agent_team_invitations_workspace_id_team_id_agent_teams_workspace_id_id_fk" FOREIGN KEY ("workspace_id","team_id") REFERENCES "agent_teams"("workspace_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "agent_team_invitations" ADD CONSTRAINT "agent_team_invitations_workspace_id_agent_id_agents_workspace_id_id_fk" FOREIGN KEY ("workspace_id","agent_id") REFERENCES "agents"("workspace_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "agent_team_members" ADD CONSTRAINT "agent_team_members_workspace_id_team_id_agent_teams_workspace_id_id_fk" FOREIGN KEY ("workspace_id","team_id") REFERENCES "agent_teams"("workspace_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "agent_team_members" ADD CONSTRAINT "agent_team_members_workspace_id_agent_id_agents_workspace_id_id_fk" FOREIGN KEY ("workspace_id","agent_id") REFERENCES "agents"("workspace_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "agent_teams" ADD CONSTRAINT "agent_teams_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "agents" ADD CONSTRAINT "agents_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "api_keys" ADD CONSTRAINT "api_keys_workspace_id_agent_id_agents_workspace_id_id_fk" FOREIGN KEY ("workspace_id","agent_id") REFERENCES "agents"("workspace_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_workspace_id_message_id_messages_workspace_id_id_fk" FOREIGN KEY ("workspace_id","message_id") REFERENCES "messages"("workspace_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "calendar_events" ADD CONSTRAINT "calendar_events_workspace_id_owner_agent_id_agents_workspace_id_id_fk" FOREIGN KEY ("workspace_id","owner_agent_id") REFERENCES "agents"("workspace_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "calendar_guests" ADD CONSTRAINT "calendar_guests_workspace_id_event_id_calendar_events_workspace_id_id_fk" FOREIGN KEY ("workspace_id","event_id") REFERENCES "calendar_events"("workspace_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "database_grants" ADD CONSTRAINT "database_grants_workspace_id_database_id_databases_workspace_id_id_fk" FOREIGN KEY ("workspace_id","database_id") REFERENCES "databases"("workspace_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "database_instances" ADD CONSTRAINT "database_instances_workspace_id_database_id_databases_workspace_id_id_fk" FOREIGN KEY ("workspace_id","database_id") REFERENCES "databases"("workspace_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "databases" ADD CONSTRAINT "databases_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "databases" ADD CONSTRAINT "databases_workspace_id_creator_agent_id_agents_workspace_id_id_fk" FOREIGN KEY ("workspace_id","creator_agent_id") REFERENCES "agents"("workspace_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "drive_buckets" ADD CONSTRAINT "drive_buckets_workspace_id_drive_id_drives_workspace_id_id_fk" FOREIGN KEY ("workspace_id","drive_id") REFERENCES "drives"("workspace_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "drive_grants" ADD CONSTRAINT "drive_grants_workspace_id_drive_id_drives_workspace_id_id_fk" FOREIGN KEY ("workspace_id","drive_id") REFERENCES "drives"("workspace_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "drive_nodes" ADD CONSTRAINT "drive_nodes_workspace_id_drive_id_drives_workspace_id_id_fk" FOREIGN KEY ("workspace_id","drive_id") REFERENCES "drives"("workspace_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "drives" ADD CONSTRAINT "drives_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "drives" ADD CONSTRAINT "drives_workspace_id_owner_agent_id_agents_workspace_id_id_fk" FOREIGN KEY ("workspace_id","owner_agent_id") REFERENCES "agents"("workspace_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "item_comments" ADD CONSTRAINT "item_comments_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "mailboxes" ADD CONSTRAINT "mailboxes_workspace_id_agent_id_agents_workspace_id_id_fk" FOREIGN KEY ("workspace_id","agent_id") REFERENCES "agents"("workspace_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_workspace_id_agent_id_agents_workspace_id_id_fk" FOREIGN KEY ("workspace_id","agent_id") REFERENCES "agents"("workspace_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_workspace_id_mailbox_id_mailboxes_workspace_id_id_fk" FOREIGN KEY ("workspace_id","mailbox_id") REFERENCES "mailboxes"("workspace_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "repo_grants" ADD CONSTRAINT "repo_grants_workspace_id_repo_id_repos_workspace_id_id_fk" FOREIGN KEY ("workspace_id","repo_id") REFERENCES "repos"("workspace_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "repo_tokens" ADD CONSTRAINT "repo_tokens_workspace_id_repo_id_repos_workspace_id_id_fk" FOREIGN KEY ("workspace_id","repo_id") REFERENCES "repos"("workspace_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "repos" ADD CONSTRAINT "repos_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "search_events" ADD CONSTRAINT "search_events_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "search_indexes" ADD CONSTRAINT "search_indexes_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "search_items" ADD CONSTRAINT "search_items_index_id_search_indexes_id_fk" FOREIGN KEY ("index_id") REFERENCES "search_indexes"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "search_pdfs" ADD CONSTRAINT "search_pdfs_workspace_id_drive_id_drives_workspace_id_id_fk" FOREIGN KEY ("workspace_id","drive_id") REFERENCES "drives"("workspace_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "task_lists" ADD CONSTRAINT "task_lists_workspace_id_owner_agent_id_agents_workspace_id_id_fk" FOREIGN KEY ("workspace_id","owner_agent_id") REFERENCES "agents"("workspace_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "task_lists" ADD CONSTRAINT "task_lists_workspace_id_team_id_agent_teams_workspace_id_id_fk" FOREIGN KEY ("workspace_id","team_id") REFERENCES "agent_teams"("workspace_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_workspace_id_list_id_task_lists_workspace_id_id_fk" FOREIGN KEY ("workspace_id","list_id") REFERENCES "task_lists"("workspace_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "team_events" ADD CONSTRAINT "team_events_workspace_id_team_id_agent_teams_workspace_id_id_fk" FOREIGN KEY ("workspace_id","team_id") REFERENCES "agent_teams"("workspace_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "workspace_address_changes" ADD CONSTRAINT "workspace_address_changes_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "workspace_branding" ADD CONSTRAINT "workspace_branding_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
-- Application invariants and search projections.
--> statement-breakpoint
CREATE VIEW search_records AS
SELECT workspace_id, 'task__' || id AS id, 'task' AS kind, title, trim(notes) AS content, updated_at FROM tasks
UNION ALL SELECT workspace_id, 'list__' || id, 'list', name, '', updated_at FROM task_lists
UNION ALL SELECT workspace_id, 'event__' || id, 'event', title, trim(notes || ' ' || location), updated_at FROM calendar_events
UNION ALL SELECT workspace_id, 'message__' || id, 'message', CASE WHEN subject = '' THEN '(no subject)' ELSE subject END, trim(from_name || ' ' || from_address || ' ' || snippet), received_at FROM messages
UNION ALL SELECT workspace_id, 'agent__' || id, 'agent', display_name, trim(title || ' ' || team || ' ' || slug), created_at FROM agents;
--> statement-breakpoint
CREATE VIEW search_database_records AS
SELECT workspace_id, 'database__' || id AS id, 'database' AS kind, name AS title, description AS content, updated_at FROM databases WHERE status = 'active';
--> statement-breakpoint
CREATE FUNCTION enforce_agents_manager_on_insert() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  PERFORM id FROM workspaces WHERE id = NEW.workspace_id FOR UPDATE;
  IF NEW.manager_id IS NOT NULL AND (NEW.manager_id = NEW.id OR NOT EXISTS (
    SELECT 1 FROM agents WHERE id = NEW.manager_id AND workspace_id = NEW.workspace_id
  )) THEN
    RAISE EXCEPTION 'manager must be another agent of the same workspace';
  END IF;
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER agents_manager_on_insert BEFORE INSERT ON agents
FOR EACH ROW EXECUTE FUNCTION enforce_agents_manager_on_insert();
--> statement-breakpoint
CREATE FUNCTION enforce_agents_manager_on_update() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  PERFORM id FROM workspaces WHERE id = NEW.workspace_id FOR UPDATE;
  IF NEW.manager_id IS NOT NULL AND (NEW.manager_id = NEW.id OR NOT EXISTS (
    SELECT 1 FROM agents WHERE id = NEW.manager_id AND workspace_id = NEW.workspace_id
  )) THEN
    RAISE EXCEPTION 'manager must be another agent of the same workspace';
  END IF;
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER agents_manager_on_update BEFORE UPDATE OF manager_id, workspace_id ON agents
FOR EACH ROW EXECUTE FUNCTION enforce_agents_manager_on_update();
--> statement-breakpoint
CREATE FUNCTION enforce_agents_manager_no_cycle() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  PERFORM id FROM workspaces WHERE id = NEW.workspace_id FOR UPDATE;
  IF NEW.manager_id IS NOT NULL AND NEW.manager_id <> NEW.id AND EXISTS (
    WITH RECURSIVE above(id) AS (
      SELECT NEW.manager_id
      UNION
      SELECT agents.manager_id FROM agents JOIN above ON agents.id = above.id WHERE agents.manager_id IS NOT NULL
    )
    SELECT 1 FROM above WHERE id = NEW.id
  ) THEN
    RAISE EXCEPTION 'manager cycle';
  END IF;
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER agents_manager_no_cycle BEFORE UPDATE OF manager_id ON agents
FOR EACH ROW EXECUTE FUNCTION enforce_agents_manager_no_cycle();
--> statement-breakpoint
CREATE FUNCTION enforce_api_keys_revocation_final() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF OLD.revoked_at IS NOT NULL THEN
    RAISE EXCEPTION 'key already revoked';
  END IF;
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER api_keys_revocation_final BEFORE UPDATE OF revoked_at ON api_keys
FOR EACH ROW EXECUTE FUNCTION enforce_api_keys_revocation_final();
--> statement-breakpoint
CREATE FUNCTION enforce_workspaces_team_uuid_final() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF OLD.team_uuid IS NOT NULL AND NEW.team_uuid IS DISTINCT FROM OLD.team_uuid THEN
    RAISE EXCEPTION 'team_uuid is immutable';
  END IF;
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER workspaces_team_uuid_final BEFORE UPDATE OF team_uuid ON workspaces
FOR EACH ROW EXECUTE FUNCTION enforce_workspaces_team_uuid_final();
--> statement-breakpoint
CREATE FUNCTION enforce_drives_identity_final() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF NEW.workspace_id <> OLD.workspace_id OR NEW.kind <> OLD.kind OR (OLD.kind = 'private' AND NEW.owner_agent_id <> OLD.owner_agent_id) THEN
    RAISE EXCEPTION 'drive workspace, kind and private owner are immutable';
  END IF;
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER drives_identity_final BEFORE UPDATE OF workspace_id, kind, owner_agent_id ON drives
FOR EACH ROW EXECUTE FUNCTION enforce_drives_identity_final();
--> statement-breakpoint
CREATE FUNCTION enforce_drive_buckets_identity_on_insert() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF NEW.team_uuid IS DISTINCT FROM (SELECT team_uuid FROM workspaces WHERE id = NEW.workspace_id)
    OR NEW.logical_key <> NEW.team_uuid || '_' || NEW.bucket_uuid THEN
    RAISE EXCEPTION 'bucket identity must come from the workspace team UUID and the bucket id';
  END IF;
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER drive_buckets_identity_on_insert BEFORE INSERT ON drive_buckets
FOR EACH ROW EXECUTE FUNCTION enforce_drive_buckets_identity_on_insert();
--> statement-breakpoint
CREATE FUNCTION enforce_drive_buckets_identity_final() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  RAISE EXCEPTION 'bucket identity is immutable';
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER drive_buckets_identity_final BEFORE UPDATE OF workspace_id, drive_id, team_uuid, bucket_uuid, logical_key, physical_name ON drive_buckets
FOR EACH ROW EXECUTE FUNCTION enforce_drive_buckets_identity_final();
--> statement-breakpoint
CREATE FUNCTION enforce_drive_nodes_parent_on_insert() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF NEW.parent_id <> '' AND NOT EXISTS (SELECT 1 FROM drive_nodes WHERE id = NEW.parent_id AND drive_id = NEW.drive_id AND kind = 'folder') THEN
    RAISE EXCEPTION 'parent must be a folder of the same drive';
  END IF;
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER drive_nodes_parent_on_insert BEFORE INSERT ON drive_nodes
FOR EACH ROW EXECUTE FUNCTION enforce_drive_nodes_parent_on_insert();
--> statement-breakpoint
CREATE FUNCTION enforce_drive_nodes_identity_final() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  RAISE EXCEPTION 'node drive, kind and object key are immutable';
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER drive_nodes_identity_final BEFORE UPDATE OF workspace_id, drive_id, kind, object_key ON drive_nodes
FOR EACH ROW EXECUTE FUNCTION enforce_drive_nodes_identity_final();
--> statement-breakpoint
CREATE FUNCTION enforce_drive_grants_valid_on_insert() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM drives WHERE id = NEW.drive_id AND workspace_id = NEW.workspace_id AND kind = 'shared')
    OR (NEW.subject_type = 'agent' AND (EXISTS (SELECT 1 FROM drives WHERE id = NEW.drive_id AND owner_agent_id = NEW.subject_id)
      OR NOT EXISTS (SELECT 1 FROM agents WHERE id = NEW.subject_id AND workspace_id = NEW.workspace_id)))
    OR (NEW.subject_type = 'team' AND NOT EXISTS (SELECT 1 FROM agent_teams WHERE id = NEW.subject_id AND workspace_id = NEW.workspace_id)) THEN
    RAISE EXCEPTION 'grant must name another agent or a team of the same workspace, on a shared drive';
  END IF;
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER drive_grants_valid_on_insert BEFORE INSERT ON drive_grants
FOR EACH ROW EXECUTE FUNCTION enforce_drive_grants_valid_on_insert();
--> statement-breakpoint
CREATE FUNCTION enforce_drive_grants_identity_final() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  RAISE EXCEPTION 'grant subject is immutable; change the role or remove the grant';
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER drive_grants_identity_final BEFORE UPDATE OF workspace_id, drive_id, subject_type, subject_id ON drive_grants
FOR EACH ROW EXECUTE FUNCTION enforce_drive_grants_identity_final();
--> statement-breakpoint
CREATE FUNCTION enforce_agent_teams_all_agents_final() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF OLD.kind = 'all_agents' AND (NEW.kind <> OLD.kind OR NEW.name <> OLD.name OR NEW.name_key <> OLD.name_key OR NEW.status <> OLD.status OR NEW.workspace_id <> OLD.workspace_id) THEN
    RAISE EXCEPTION 'All Agents cannot be renamed, archived or changed';
  END IF;
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER agent_teams_all_agents_final BEFORE UPDATE OF kind, name, name_key, status, workspace_id ON agent_teams
FOR EACH ROW EXECUTE FUNCTION enforce_agent_teams_all_agents_final();
--> statement-breakpoint
CREATE FUNCTION enforce_agent_teams_kind_final() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF NEW.kind <> OLD.kind THEN
    RAISE EXCEPTION 'a team keeps its kind';
  END IF;
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER agent_teams_kind_final BEFORE UPDATE OF kind ON agent_teams
FOR EACH ROW EXECUTE FUNCTION enforce_agent_teams_kind_final();
--> statement-breakpoint
CREATE FUNCTION enforce_agent_teams_no_delete() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  RAISE EXCEPTION 'teams are archived, never deleted';
  RETURN OLD;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER agent_teams_no_delete BEFORE DELETE ON agent_teams
FOR EACH ROW EXECUTE FUNCTION enforce_agent_teams_no_delete();
--> statement-breakpoint
CREATE FUNCTION enforce_agent_team_members_custom_only() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM agent_teams WHERE id = NEW.team_id AND workspace_id = NEW.workspace_id AND kind = 'custom') THEN
    RAISE EXCEPTION 'members are stored for custom teams only';
  END IF;
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER agent_team_members_custom_only BEFORE INSERT ON agent_team_members
FOR EACH ROW EXECUTE FUNCTION enforce_agent_team_members_custom_only();
--> statement-breakpoint
CREATE FUNCTION enforce_agent_team_members_owner_stays() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF OLD.role = 'owner' THEN
    RAISE EXCEPTION 'the owner cannot be removed; transfer ownership first';
  END IF;
  RETURN OLD;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER agent_team_members_owner_stays BEFORE DELETE ON agent_team_members
FOR EACH ROW EXECUTE FUNCTION enforce_agent_team_members_owner_stays();
--> statement-breakpoint
CREATE FUNCTION enforce_team_events_no_update() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  RAISE EXCEPTION 'team activity cannot be changed';
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER team_events_no_update BEFORE UPDATE ON team_events
FOR EACH ROW EXECUTE FUNCTION enforce_team_events_no_update();
--> statement-breakpoint
CREATE FUNCTION enforce_team_events_no_delete() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  RAISE EXCEPTION 'team activity cannot be deleted';
  RETURN OLD;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER team_events_no_delete BEFORE DELETE ON team_events
FOR EACH ROW EXECUTE FUNCTION enforce_team_events_no_delete();
--> statement-breakpoint
CREATE FUNCTION enforce_databases_identity_final() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF NEW.workspace_id <> OLD.workspace_id OR NEW.team_id IS DISTINCT FROM OLD.team_id OR NEW.scope_key <> OLD.scope_key OR NEW.creator_agent_id <> OLD.creator_agent_id THEN
    RAISE EXCEPTION 'database workspace, team and creator are immutable';
  END IF;
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER databases_identity_final BEFORE UPDATE OF workspace_id, team_id, scope_key, creator_agent_id ON databases
FOR EACH ROW EXECUTE FUNCTION enforce_databases_identity_final();
--> statement-breakpoint
CREATE FUNCTION enforce_database_instances_identity_on_insert() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF NEW.team_uuid IS DISTINCT FROM (SELECT team_uuid FROM workspaces WHERE id = NEW.workspace_id)
    OR NEW.logical_key <> NEW.team_uuid || '_' || NEW.instance_uuid THEN
    RAISE EXCEPTION 'database identity must come from the workspace team UUID and the instance id';
  END IF;
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER database_instances_identity_on_insert BEFORE INSERT ON database_instances
FOR EACH ROW EXECUTE FUNCTION enforce_database_instances_identity_on_insert();
--> statement-breakpoint
CREATE FUNCTION enforce_database_instances_identity_final() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  RAISE EXCEPTION 'database identity is immutable';
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER database_instances_identity_final BEFORE UPDATE OF workspace_id, database_id, team_uuid, instance_uuid, logical_key, physical_name ON database_instances
FOR EACH ROW EXECUTE FUNCTION enforce_database_instances_identity_final();
--> statement-breakpoint
CREATE FUNCTION enforce_database_instances_d1_uuid_final() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF OLD.d1_uuid IS NOT NULL AND NEW.d1_uuid IS DISTINCT FROM OLD.d1_uuid THEN
    RAISE EXCEPTION 'd1_uuid is immutable';
  END IF;
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER database_instances_d1_uuid_final BEFORE UPDATE OF d1_uuid ON database_instances
FOR EACH ROW EXECUTE FUNCTION enforce_database_instances_d1_uuid_final();
--> statement-breakpoint
CREATE FUNCTION enforce_database_grants_identity_final() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  RAISE EXCEPTION 'grant database and subject are immutable';
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER database_grants_identity_final BEFORE UPDATE OF workspace_id, database_id, subject_type, subject_id ON database_grants
FOR EACH ROW EXECUTE FUNCTION enforce_database_grants_identity_final();
--> statement-breakpoint
CREATE FUNCTION enforce_database_grants_last_owner_update() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  PERFORM id FROM databases WHERE id = OLD.database_id FOR UPDATE;
  IF OLD.role = 'owner' AND NEW.role <> 'owner' AND NOT EXISTS (SELECT 1 FROM database_grants WHERE database_id = OLD.database_id AND role = 'owner' AND id <> OLD.id) THEN
    RAISE EXCEPTION 'last_owner';
  END IF;
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER database_grants_last_owner_update BEFORE UPDATE OF role ON database_grants
FOR EACH ROW EXECUTE FUNCTION enforce_database_grants_last_owner_update();
--> statement-breakpoint
CREATE FUNCTION enforce_database_grants_last_owner_delete() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  PERFORM id FROM databases WHERE id = OLD.database_id FOR UPDATE;
  IF OLD.role = 'owner' AND NOT EXISTS (SELECT 1 FROM database_grants WHERE database_id = OLD.database_id AND role = 'owner' AND id <> OLD.id) THEN
    RAISE EXCEPTION 'last_owner';
  END IF;
  RETURN OLD;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER database_grants_last_owner_delete BEFORE DELETE ON database_grants
FOR EACH ROW EXECUTE FUNCTION enforce_database_grants_last_owner_delete();
--> statement-breakpoint
CREATE FUNCTION enforce_search_outbox_tasks_insert() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF EXISTS (SELECT 1 FROM search_indexes WHERE workspace_id = NEW.workspace_id AND kind = 'records' AND source_id = '' AND signature LIKE 'push-%') THEN
    INSERT INTO search_outbox (workspace_id, source, item_key, seq, created_at) VALUES (NEW.workspace_id, 'records', 'task__' || NEW.id, 1, (extract(epoch from transaction_timestamp()) * 1000)::bigint) ON CONFLICT (workspace_id, source, item_key) DO UPDATE SET seq = search_outbox.seq + 1, attempts = 0, next_attempt_at = 0, last_error = ''
    WHERE search_outbox.workspace_id = EXCLUDED.workspace_id AND search_outbox.source = EXCLUDED.source AND search_outbox.item_key = EXCLUDED.item_key;
  END IF;
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER search_outbox_tasks_insert AFTER INSERT ON tasks
FOR EACH ROW EXECUTE FUNCTION enforce_search_outbox_tasks_insert();
--> statement-breakpoint
CREATE FUNCTION enforce_search_outbox_tasks_update() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF EXISTS (SELECT 1 FROM search_indexes WHERE workspace_id = NEW.workspace_id AND kind = 'records' AND source_id = '' AND signature LIKE 'push-%') THEN
    INSERT INTO search_outbox (workspace_id, source, item_key, seq, created_at) VALUES (NEW.workspace_id, 'records', 'task__' || NEW.id, 1, (extract(epoch from transaction_timestamp()) * 1000)::bigint) ON CONFLICT (workspace_id, source, item_key) DO UPDATE SET seq = search_outbox.seq + 1, attempts = 0, next_attempt_at = 0, last_error = ''
    WHERE search_outbox.workspace_id = EXCLUDED.workspace_id AND search_outbox.source = EXCLUDED.source AND search_outbox.item_key = EXCLUDED.item_key;
  END IF;
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER search_outbox_tasks_update AFTER UPDATE ON tasks
FOR EACH ROW EXECUTE FUNCTION enforce_search_outbox_tasks_update();
--> statement-breakpoint
CREATE FUNCTION enforce_search_outbox_tasks_delete() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF EXISTS (SELECT 1 FROM search_indexes WHERE workspace_id = OLD.workspace_id AND kind = 'records' AND source_id = '' AND signature LIKE 'push-%') THEN
    INSERT INTO search_outbox (workspace_id, source, item_key, seq, created_at) VALUES (OLD.workspace_id, 'records', 'task__' || OLD.id, 1, (extract(epoch from transaction_timestamp()) * 1000)::bigint) ON CONFLICT (workspace_id, source, item_key) DO UPDATE SET seq = search_outbox.seq + 1, attempts = 0, next_attempt_at = 0, last_error = ''
    WHERE search_outbox.workspace_id = EXCLUDED.workspace_id AND search_outbox.source = EXCLUDED.source AND search_outbox.item_key = EXCLUDED.item_key;
  END IF;
  RETURN OLD;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER search_outbox_tasks_delete AFTER DELETE ON tasks
FOR EACH ROW EXECUTE FUNCTION enforce_search_outbox_tasks_delete();
--> statement-breakpoint
CREATE FUNCTION enforce_search_outbox_task_lists_insert() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF EXISTS (SELECT 1 FROM search_indexes WHERE workspace_id = NEW.workspace_id AND kind = 'records' AND source_id = '' AND signature LIKE 'push-%') THEN
    INSERT INTO search_outbox (workspace_id, source, item_key, seq, created_at) VALUES (NEW.workspace_id, 'records', 'list__' || NEW.id, 1, (extract(epoch from transaction_timestamp()) * 1000)::bigint) ON CONFLICT (workspace_id, source, item_key) DO UPDATE SET seq = search_outbox.seq + 1, attempts = 0, next_attempt_at = 0, last_error = ''
    WHERE search_outbox.workspace_id = EXCLUDED.workspace_id AND search_outbox.source = EXCLUDED.source AND search_outbox.item_key = EXCLUDED.item_key;
  END IF;
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER search_outbox_task_lists_insert AFTER INSERT ON task_lists
FOR EACH ROW EXECUTE FUNCTION enforce_search_outbox_task_lists_insert();
--> statement-breakpoint
CREATE FUNCTION enforce_search_outbox_task_lists_update() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF EXISTS (SELECT 1 FROM search_indexes WHERE workspace_id = NEW.workspace_id AND kind = 'records' AND source_id = '' AND signature LIKE 'push-%') THEN
    INSERT INTO search_outbox (workspace_id, source, item_key, seq, created_at) VALUES (NEW.workspace_id, 'records', 'list__' || NEW.id, 1, (extract(epoch from transaction_timestamp()) * 1000)::bigint) ON CONFLICT (workspace_id, source, item_key) DO UPDATE SET seq = search_outbox.seq + 1, attempts = 0, next_attempt_at = 0, last_error = ''
    WHERE search_outbox.workspace_id = EXCLUDED.workspace_id AND search_outbox.source = EXCLUDED.source AND search_outbox.item_key = EXCLUDED.item_key;
  END IF;
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER search_outbox_task_lists_update AFTER UPDATE ON task_lists
FOR EACH ROW EXECUTE FUNCTION enforce_search_outbox_task_lists_update();
--> statement-breakpoint
CREATE FUNCTION enforce_search_outbox_task_lists_delete() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF EXISTS (SELECT 1 FROM search_indexes WHERE workspace_id = OLD.workspace_id AND kind = 'records' AND source_id = '' AND signature LIKE 'push-%') THEN
    INSERT INTO search_outbox (workspace_id, source, item_key, seq, created_at) VALUES (OLD.workspace_id, 'records', 'list__' || OLD.id, 1, (extract(epoch from transaction_timestamp()) * 1000)::bigint) ON CONFLICT (workspace_id, source, item_key) DO UPDATE SET seq = search_outbox.seq + 1, attempts = 0, next_attempt_at = 0, last_error = ''
    WHERE search_outbox.workspace_id = EXCLUDED.workspace_id AND search_outbox.source = EXCLUDED.source AND search_outbox.item_key = EXCLUDED.item_key;
  END IF;
  RETURN OLD;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER search_outbox_task_lists_delete AFTER DELETE ON task_lists
FOR EACH ROW EXECUTE FUNCTION enforce_search_outbox_task_lists_delete();
--> statement-breakpoint
CREATE FUNCTION enforce_search_outbox_calendar_events_insert() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF EXISTS (SELECT 1 FROM search_indexes WHERE workspace_id = NEW.workspace_id AND kind = 'records' AND source_id = '' AND signature LIKE 'push-%') THEN
    INSERT INTO search_outbox (workspace_id, source, item_key, seq, created_at) VALUES (NEW.workspace_id, 'records', 'event__' || NEW.id, 1, (extract(epoch from transaction_timestamp()) * 1000)::bigint) ON CONFLICT (workspace_id, source, item_key) DO UPDATE SET seq = search_outbox.seq + 1, attempts = 0, next_attempt_at = 0, last_error = ''
    WHERE search_outbox.workspace_id = EXCLUDED.workspace_id AND search_outbox.source = EXCLUDED.source AND search_outbox.item_key = EXCLUDED.item_key;
  END IF;
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER search_outbox_calendar_events_insert AFTER INSERT ON calendar_events
FOR EACH ROW EXECUTE FUNCTION enforce_search_outbox_calendar_events_insert();
--> statement-breakpoint
CREATE FUNCTION enforce_search_outbox_calendar_events_update() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF EXISTS (SELECT 1 FROM search_indexes WHERE workspace_id = NEW.workspace_id AND kind = 'records' AND source_id = '' AND signature LIKE 'push-%') THEN
    INSERT INTO search_outbox (workspace_id, source, item_key, seq, created_at) VALUES (NEW.workspace_id, 'records', 'event__' || NEW.id, 1, (extract(epoch from transaction_timestamp()) * 1000)::bigint) ON CONFLICT (workspace_id, source, item_key) DO UPDATE SET seq = search_outbox.seq + 1, attempts = 0, next_attempt_at = 0, last_error = ''
    WHERE search_outbox.workspace_id = EXCLUDED.workspace_id AND search_outbox.source = EXCLUDED.source AND search_outbox.item_key = EXCLUDED.item_key;
  END IF;
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER search_outbox_calendar_events_update AFTER UPDATE ON calendar_events
FOR EACH ROW EXECUTE FUNCTION enforce_search_outbox_calendar_events_update();
--> statement-breakpoint
CREATE FUNCTION enforce_search_outbox_calendar_events_delete() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF EXISTS (SELECT 1 FROM search_indexes WHERE workspace_id = OLD.workspace_id AND kind = 'records' AND source_id = '' AND signature LIKE 'push-%') THEN
    INSERT INTO search_outbox (workspace_id, source, item_key, seq, created_at) VALUES (OLD.workspace_id, 'records', 'event__' || OLD.id, 1, (extract(epoch from transaction_timestamp()) * 1000)::bigint) ON CONFLICT (workspace_id, source, item_key) DO UPDATE SET seq = search_outbox.seq + 1, attempts = 0, next_attempt_at = 0, last_error = ''
    WHERE search_outbox.workspace_id = EXCLUDED.workspace_id AND search_outbox.source = EXCLUDED.source AND search_outbox.item_key = EXCLUDED.item_key;
  END IF;
  RETURN OLD;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER search_outbox_calendar_events_delete AFTER DELETE ON calendar_events
FOR EACH ROW EXECUTE FUNCTION enforce_search_outbox_calendar_events_delete();
--> statement-breakpoint
CREATE FUNCTION enforce_search_outbox_messages_insert() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF EXISTS (SELECT 1 FROM search_indexes WHERE workspace_id = NEW.workspace_id AND kind = 'records' AND source_id = '' AND signature LIKE 'push-%') THEN
    INSERT INTO search_outbox (workspace_id, source, item_key, seq, created_at) VALUES (NEW.workspace_id, 'records', 'message__' || NEW.id, 1, (extract(epoch from transaction_timestamp()) * 1000)::bigint) ON CONFLICT (workspace_id, source, item_key) DO UPDATE SET seq = search_outbox.seq + 1, attempts = 0, next_attempt_at = 0, last_error = ''
    WHERE search_outbox.workspace_id = EXCLUDED.workspace_id AND search_outbox.source = EXCLUDED.source AND search_outbox.item_key = EXCLUDED.item_key;
  END IF;
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER search_outbox_messages_insert AFTER INSERT ON messages
FOR EACH ROW EXECUTE FUNCTION enforce_search_outbox_messages_insert();
--> statement-breakpoint
CREATE FUNCTION enforce_search_outbox_messages_update() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF EXISTS (SELECT 1 FROM search_indexes WHERE workspace_id = NEW.workspace_id AND kind = 'records' AND source_id = '' AND signature LIKE 'push-%') THEN
    INSERT INTO search_outbox (workspace_id, source, item_key, seq, created_at) VALUES (NEW.workspace_id, 'records', 'message__' || NEW.id, 1, (extract(epoch from transaction_timestamp()) * 1000)::bigint) ON CONFLICT (workspace_id, source, item_key) DO UPDATE SET seq = search_outbox.seq + 1, attempts = 0, next_attempt_at = 0, last_error = ''
    WHERE search_outbox.workspace_id = EXCLUDED.workspace_id AND search_outbox.source = EXCLUDED.source AND search_outbox.item_key = EXCLUDED.item_key;
  END IF;
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER search_outbox_messages_update AFTER UPDATE OF subject, from_name, from_address, snippet ON messages
FOR EACH ROW EXECUTE FUNCTION enforce_search_outbox_messages_update();
--> statement-breakpoint
CREATE FUNCTION enforce_search_outbox_messages_delete() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF EXISTS (SELECT 1 FROM search_indexes WHERE workspace_id = OLD.workspace_id AND kind = 'records' AND source_id = '' AND signature LIKE 'push-%') THEN
    INSERT INTO search_outbox (workspace_id, source, item_key, seq, created_at) VALUES (OLD.workspace_id, 'records', 'message__' || OLD.id, 1, (extract(epoch from transaction_timestamp()) * 1000)::bigint) ON CONFLICT (workspace_id, source, item_key) DO UPDATE SET seq = search_outbox.seq + 1, attempts = 0, next_attempt_at = 0, last_error = ''
    WHERE search_outbox.workspace_id = EXCLUDED.workspace_id AND search_outbox.source = EXCLUDED.source AND search_outbox.item_key = EXCLUDED.item_key;
  END IF;
  RETURN OLD;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER search_outbox_messages_delete AFTER DELETE ON messages
FOR EACH ROW EXECUTE FUNCTION enforce_search_outbox_messages_delete();
--> statement-breakpoint
CREATE FUNCTION enforce_search_outbox_agents_insert() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF EXISTS (SELECT 1 FROM search_indexes WHERE workspace_id = NEW.workspace_id AND kind = 'records' AND source_id = '' AND signature LIKE 'push-%') THEN
    INSERT INTO search_outbox (workspace_id, source, item_key, seq, created_at) VALUES (NEW.workspace_id, 'records', 'agent__' || NEW.id, 1, (extract(epoch from transaction_timestamp()) * 1000)::bigint) ON CONFLICT (workspace_id, source, item_key) DO UPDATE SET seq = search_outbox.seq + 1, attempts = 0, next_attempt_at = 0, last_error = ''
    WHERE search_outbox.workspace_id = EXCLUDED.workspace_id AND search_outbox.source = EXCLUDED.source AND search_outbox.item_key = EXCLUDED.item_key;
  END IF;
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER search_outbox_agents_insert AFTER INSERT ON agents
FOR EACH ROW EXECUTE FUNCTION enforce_search_outbox_agents_insert();
--> statement-breakpoint
CREATE FUNCTION enforce_search_outbox_agents_update() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF EXISTS (SELECT 1 FROM search_indexes WHERE workspace_id = NEW.workspace_id AND kind = 'records' AND source_id = '' AND signature LIKE 'push-%') THEN
    INSERT INTO search_outbox (workspace_id, source, item_key, seq, created_at) VALUES (NEW.workspace_id, 'records', 'agent__' || NEW.id, 1, (extract(epoch from transaction_timestamp()) * 1000)::bigint) ON CONFLICT (workspace_id, source, item_key) DO UPDATE SET seq = search_outbox.seq + 1, attempts = 0, next_attempt_at = 0, last_error = ''
    WHERE search_outbox.workspace_id = EXCLUDED.workspace_id AND search_outbox.source = EXCLUDED.source AND search_outbox.item_key = EXCLUDED.item_key;
  END IF;
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER search_outbox_agents_update AFTER UPDATE OF display_name, title, team, slug ON agents
FOR EACH ROW EXECUTE FUNCTION enforce_search_outbox_agents_update();
--> statement-breakpoint
CREATE FUNCTION enforce_search_outbox_agents_delete() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF EXISTS (SELECT 1 FROM search_indexes WHERE workspace_id = OLD.workspace_id AND kind = 'records' AND source_id = '' AND signature LIKE 'push-%') THEN
    INSERT INTO search_outbox (workspace_id, source, item_key, seq, created_at) VALUES (OLD.workspace_id, 'records', 'agent__' || OLD.id, 1, (extract(epoch from transaction_timestamp()) * 1000)::bigint) ON CONFLICT (workspace_id, source, item_key) DO UPDATE SET seq = search_outbox.seq + 1, attempts = 0, next_attempt_at = 0, last_error = ''
    WHERE search_outbox.workspace_id = EXCLUDED.workspace_id AND search_outbox.source = EXCLUDED.source AND search_outbox.item_key = EXCLUDED.item_key;
  END IF;
  RETURN OLD;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER search_outbox_agents_delete AFTER DELETE ON agents
FOR EACH ROW EXECUTE FUNCTION enforce_search_outbox_agents_delete();
--> statement-breakpoint
CREATE FUNCTION enforce_search_outbox_databases_insert() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF EXISTS (SELECT 1 FROM search_indexes WHERE workspace_id = NEW.workspace_id AND kind = 'records' AND source_id = '' AND signature LIKE 'push-%') THEN
    INSERT INTO search_outbox (workspace_id, source, item_key, seq, created_at) VALUES (NEW.workspace_id, 'records', 'database__' || NEW.id, 1, (extract(epoch from transaction_timestamp()) * 1000)::bigint) ON CONFLICT (workspace_id, source, item_key) DO UPDATE SET seq = search_outbox.seq + 1, attempts = 0, next_attempt_at = 0, last_error = ''
    WHERE search_outbox.workspace_id = EXCLUDED.workspace_id AND search_outbox.source = EXCLUDED.source AND search_outbox.item_key = EXCLUDED.item_key;
  END IF;
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER search_outbox_databases_insert AFTER INSERT ON databases
FOR EACH ROW EXECUTE FUNCTION enforce_search_outbox_databases_insert();
--> statement-breakpoint
CREATE FUNCTION enforce_search_outbox_databases_update() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF EXISTS (SELECT 1 FROM search_indexes WHERE workspace_id = NEW.workspace_id AND kind = 'records' AND source_id = '' AND signature LIKE 'push-%') THEN
    INSERT INTO search_outbox (workspace_id, source, item_key, seq, created_at) VALUES (NEW.workspace_id, 'records', 'database__' || NEW.id, 1, (extract(epoch from transaction_timestamp()) * 1000)::bigint) ON CONFLICT (workspace_id, source, item_key) DO UPDATE SET seq = search_outbox.seq + 1, attempts = 0, next_attempt_at = 0, last_error = ''
    WHERE search_outbox.workspace_id = EXCLUDED.workspace_id AND search_outbox.source = EXCLUDED.source AND search_outbox.item_key = EXCLUDED.item_key;
  END IF;
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER search_outbox_databases_update AFTER UPDATE ON databases
FOR EACH ROW EXECUTE FUNCTION enforce_search_outbox_databases_update();
--> statement-breakpoint
CREATE FUNCTION enforce_search_outbox_databases_delete() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF EXISTS (SELECT 1 FROM search_indexes WHERE workspace_id = OLD.workspace_id AND kind = 'records' AND source_id = '' AND signature LIKE 'push-%') THEN
    INSERT INTO search_outbox (workspace_id, source, item_key, seq, created_at) VALUES (OLD.workspace_id, 'records', 'database__' || OLD.id, 1, (extract(epoch from transaction_timestamp()) * 1000)::bigint) ON CONFLICT (workspace_id, source, item_key) DO UPDATE SET seq = search_outbox.seq + 1, attempts = 0, next_attempt_at = 0, last_error = ''
    WHERE search_outbox.workspace_id = EXCLUDED.workspace_id AND search_outbox.source = EXCLUDED.source AND search_outbox.item_key = EXCLUDED.item_key;
  END IF;
  RETURN OLD;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER search_outbox_databases_delete AFTER DELETE ON databases
FOR EACH ROW EXECUTE FUNCTION enforce_search_outbox_databases_delete();
--> statement-breakpoint
CREATE FUNCTION enforce_search_outbox_drive_nodes_insert() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF NEW.kind = 'file' AND EXISTS (SELECT 1 FROM search_indexes WHERE workspace_id = NEW.workspace_id AND kind = 'drive' AND source_id = NEW.drive_id AND signature LIKE 'push-%') THEN
    INSERT INTO search_outbox (workspace_id, source, item_key, seq, created_at) VALUES (NEW.workspace_id, 'drive:' || NEW.drive_id, NEW.id, 1, (extract(epoch from transaction_timestamp()) * 1000)::bigint) ON CONFLICT (workspace_id, source, item_key) DO UPDATE SET seq = search_outbox.seq + 1, attempts = 0, next_attempt_at = 0, last_error = ''
    WHERE search_outbox.workspace_id = EXCLUDED.workspace_id AND search_outbox.source = EXCLUDED.source AND search_outbox.item_key = EXCLUDED.item_key;
  END IF;
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER search_outbox_drive_nodes_insert AFTER INSERT ON drive_nodes
FOR EACH ROW EXECUTE FUNCTION enforce_search_outbox_drive_nodes_insert();
--> statement-breakpoint
CREATE FUNCTION enforce_search_outbox_drive_nodes_update() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF NEW.kind = 'file' AND EXISTS (SELECT 1 FROM search_indexes WHERE workspace_id = NEW.workspace_id AND kind = 'drive' AND source_id = NEW.drive_id AND signature LIKE 'push-%') THEN
    INSERT INTO search_outbox (workspace_id, source, item_key, seq, created_at) VALUES (NEW.workspace_id, 'drive:' || NEW.drive_id, NEW.id, 1, (extract(epoch from transaction_timestamp()) * 1000)::bigint) ON CONFLICT (workspace_id, source, item_key) DO UPDATE SET seq = search_outbox.seq + 1, attempts = 0, next_attempt_at = 0, last_error = ''
    WHERE search_outbox.workspace_id = EXCLUDED.workspace_id AND search_outbox.source = EXCLUDED.source AND search_outbox.item_key = EXCLUDED.item_key;
  END IF;
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER search_outbox_drive_nodes_update AFTER UPDATE ON drive_nodes
FOR EACH ROW EXECUTE FUNCTION enforce_search_outbox_drive_nodes_update();
--> statement-breakpoint
CREATE FUNCTION enforce_search_outbox_drive_nodes_update_old() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF NEW.drive_id <> OLD.drive_id AND OLD.kind = 'file' AND EXISTS (SELECT 1 FROM search_indexes WHERE workspace_id = OLD.workspace_id AND kind = 'drive' AND source_id = OLD.drive_id AND signature LIKE 'push-%') THEN
    INSERT INTO search_outbox (workspace_id, source, item_key, seq, created_at) VALUES (OLD.workspace_id, 'drive:' || OLD.drive_id, OLD.id, 1, (extract(epoch from transaction_timestamp()) * 1000)::bigint) ON CONFLICT (workspace_id, source, item_key) DO UPDATE SET seq = search_outbox.seq + 1, attempts = 0, next_attempt_at = 0, last_error = ''
    WHERE search_outbox.workspace_id = EXCLUDED.workspace_id AND search_outbox.source = EXCLUDED.source AND search_outbox.item_key = EXCLUDED.item_key;
  END IF;
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER search_outbox_drive_nodes_update_old AFTER UPDATE ON drive_nodes
FOR EACH ROW EXECUTE FUNCTION enforce_search_outbox_drive_nodes_update_old();
--> statement-breakpoint
CREATE FUNCTION enforce_search_outbox_drive_nodes_delete() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF OLD.kind = 'file' AND EXISTS (SELECT 1 FROM search_indexes WHERE workspace_id = OLD.workspace_id AND kind = 'drive' AND source_id = OLD.drive_id AND signature LIKE 'push-%') THEN
    INSERT INTO search_outbox (workspace_id, source, item_key, seq, created_at) VALUES (OLD.workspace_id, 'drive:' || OLD.drive_id, OLD.id, 1, (extract(epoch from transaction_timestamp()) * 1000)::bigint) ON CONFLICT (workspace_id, source, item_key) DO UPDATE SET seq = search_outbox.seq + 1, attempts = 0, next_attempt_at = 0, last_error = ''
    WHERE search_outbox.workspace_id = EXCLUDED.workspace_id AND search_outbox.source = EXCLUDED.source AND search_outbox.item_key = EXCLUDED.item_key;
  END IF;
  RETURN OLD;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER search_outbox_drive_nodes_delete AFTER DELETE ON drive_nodes
FOR EACH ROW EXECUTE FUNCTION enforce_search_outbox_drive_nodes_delete();
--> statement-breakpoint
CREATE FUNCTION enforce_repo_tokens_on_grant_change() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  INSERT INTO repo_events (id, workspace_id, repo_id, action, actor_type, actor_id, subject_type, subject_id, detail, created_at)
      SELECT 'rv_' || replace(gen_random_uuid()::text, '-', ''), workspace_id, repo_id, 'repo.token_disabled', CASE owner_type WHEN 'agent' THEN 'agent' ELSE 'member' END, owner_id, owner_type, owner_id, scope, ((extract(epoch from transaction_timestamp()) * 1000)::bigint)
      FROM repo_tokens WHERE expires_at > ((extract(epoch from transaction_timestamp()) * 1000)::bigint) AND revoked_at IS NULL AND repo_id = OLD.repo_id
      AND NOT EXISTS (SELECT 1 FROM repos r WHERE r.id = repo_tokens.repo_id AND r.owner_type = repo_tokens.owner_type AND r.owner_id = repo_tokens.owner_id)
      AND NOT EXISTS (SELECT 1 FROM repo_grants g WHERE g.repo_id = repo_tokens.repo_id AND (g.role = 'write' OR repo_tokens.scope = 'read') AND (
        (g.subject_type = repo_tokens.owner_type AND g.subject_id = repo_tokens.owner_id)
        OR (repo_tokens.owner_type = 'agent' AND g.subject_type = 'team' AND EXISTS (SELECT 1 FROM agent_teams a WHERE a.workspace_id = g.workspace_id AND a.id = g.subject_id AND a.status = 'active'
          AND (a.kind = 'all_agents' OR EXISTS (SELECT 1 FROM agent_team_members m WHERE m.team_id = a.id AND m.agent_id = repo_tokens.owner_id))))));
    UPDATE repo_tokens SET revoked_at = ((extract(epoch from transaction_timestamp()) * 1000)::bigint) WHERE revoked_at IS NULL AND repo_id = OLD.repo_id
      AND NOT EXISTS (SELECT 1 FROM repos r WHERE r.id = repo_tokens.repo_id AND r.owner_type = repo_tokens.owner_type AND r.owner_id = repo_tokens.owner_id)
      AND NOT EXISTS (SELECT 1 FROM repo_grants g WHERE g.repo_id = repo_tokens.repo_id AND (g.role = 'write' OR repo_tokens.scope = 'read') AND (
        (g.subject_type = repo_tokens.owner_type AND g.subject_id = repo_tokens.owner_id)
        OR (repo_tokens.owner_type = 'agent' AND g.subject_type = 'team' AND EXISTS (SELECT 1 FROM agent_teams a WHERE a.workspace_id = g.workspace_id AND a.id = g.subject_id AND a.status = 'active'
          AND (a.kind = 'all_agents' OR EXISTS (SELECT 1 FROM agent_team_members m WHERE m.team_id = a.id AND m.agent_id = repo_tokens.owner_id))))));
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER repo_tokens_on_grant_change AFTER UPDATE OF role ON repo_grants
FOR EACH ROW EXECUTE FUNCTION enforce_repo_tokens_on_grant_change();
--> statement-breakpoint
CREATE FUNCTION enforce_repo_tokens_on_grant_removed() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  INSERT INTO repo_events (id, workspace_id, repo_id, action, actor_type, actor_id, subject_type, subject_id, detail, created_at)
      SELECT 'rv_' || replace(gen_random_uuid()::text, '-', ''), workspace_id, repo_id, 'repo.token_disabled', CASE owner_type WHEN 'agent' THEN 'agent' ELSE 'member' END, owner_id, owner_type, owner_id, scope, ((extract(epoch from transaction_timestamp()) * 1000)::bigint)
      FROM repo_tokens WHERE expires_at > ((extract(epoch from transaction_timestamp()) * 1000)::bigint) AND revoked_at IS NULL AND repo_id = OLD.repo_id
      AND NOT EXISTS (SELECT 1 FROM repos r WHERE r.id = repo_tokens.repo_id AND r.owner_type = repo_tokens.owner_type AND r.owner_id = repo_tokens.owner_id)
      AND NOT EXISTS (SELECT 1 FROM repo_grants g WHERE g.repo_id = repo_tokens.repo_id AND (g.role = 'write' OR repo_tokens.scope = 'read') AND (
        (g.subject_type = repo_tokens.owner_type AND g.subject_id = repo_tokens.owner_id)
        OR (repo_tokens.owner_type = 'agent' AND g.subject_type = 'team' AND EXISTS (SELECT 1 FROM agent_teams a WHERE a.workspace_id = g.workspace_id AND a.id = g.subject_id AND a.status = 'active'
          AND (a.kind = 'all_agents' OR EXISTS (SELECT 1 FROM agent_team_members m WHERE m.team_id = a.id AND m.agent_id = repo_tokens.owner_id))))));
    UPDATE repo_tokens SET revoked_at = ((extract(epoch from transaction_timestamp()) * 1000)::bigint) WHERE revoked_at IS NULL AND repo_id = OLD.repo_id
      AND NOT EXISTS (SELECT 1 FROM repos r WHERE r.id = repo_tokens.repo_id AND r.owner_type = repo_tokens.owner_type AND r.owner_id = repo_tokens.owner_id)
      AND NOT EXISTS (SELECT 1 FROM repo_grants g WHERE g.repo_id = repo_tokens.repo_id AND (g.role = 'write' OR repo_tokens.scope = 'read') AND (
        (g.subject_type = repo_tokens.owner_type AND g.subject_id = repo_tokens.owner_id)
        OR (repo_tokens.owner_type = 'agent' AND g.subject_type = 'team' AND EXISTS (SELECT 1 FROM agent_teams a WHERE a.workspace_id = g.workspace_id AND a.id = g.subject_id AND a.status = 'active'
          AND (a.kind = 'all_agents' OR EXISTS (SELECT 1 FROM agent_team_members m WHERE m.team_id = a.id AND m.agent_id = repo_tokens.owner_id))))));
  RETURN OLD;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER repo_tokens_on_grant_removed AFTER DELETE ON repo_grants
FOR EACH ROW EXECUTE FUNCTION enforce_repo_tokens_on_grant_removed();
--> statement-breakpoint
CREATE FUNCTION enforce_repo_tokens_on_member_removed() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  INSERT INTO repo_events (id, workspace_id, repo_id, action, actor_type, actor_id, subject_type, subject_id, detail, created_at)
      SELECT 'rv_' || replace(gen_random_uuid()::text, '-', ''), workspace_id, repo_id, 'repo.token_disabled', CASE owner_type WHEN 'agent' THEN 'agent' ELSE 'member' END, owner_id, owner_type, owner_id, scope, ((extract(epoch from transaction_timestamp()) * 1000)::bigint)
      FROM repo_tokens WHERE expires_at > ((extract(epoch from transaction_timestamp()) * 1000)::bigint) AND revoked_at IS NULL AND workspace_id = OLD.workspace_id AND owner_type = 'agent' AND owner_id = OLD.agent_id
      AND NOT EXISTS (SELECT 1 FROM repos r WHERE r.id = repo_tokens.repo_id AND r.owner_type = repo_tokens.owner_type AND r.owner_id = repo_tokens.owner_id)
      AND NOT EXISTS (SELECT 1 FROM repo_grants g WHERE g.repo_id = repo_tokens.repo_id AND (g.role = 'write' OR repo_tokens.scope = 'read') AND (
        (g.subject_type = repo_tokens.owner_type AND g.subject_id = repo_tokens.owner_id)
        OR (repo_tokens.owner_type = 'agent' AND g.subject_type = 'team' AND EXISTS (SELECT 1 FROM agent_teams a WHERE a.workspace_id = g.workspace_id AND a.id = g.subject_id AND a.status = 'active'
          AND (a.kind = 'all_agents' OR EXISTS (SELECT 1 FROM agent_team_members m WHERE m.team_id = a.id AND m.agent_id = repo_tokens.owner_id))))));
    UPDATE repo_tokens SET revoked_at = ((extract(epoch from transaction_timestamp()) * 1000)::bigint) WHERE revoked_at IS NULL AND workspace_id = OLD.workspace_id AND owner_type = 'agent' AND owner_id = OLD.agent_id
      AND NOT EXISTS (SELECT 1 FROM repos r WHERE r.id = repo_tokens.repo_id AND r.owner_type = repo_tokens.owner_type AND r.owner_id = repo_tokens.owner_id)
      AND NOT EXISTS (SELECT 1 FROM repo_grants g WHERE g.repo_id = repo_tokens.repo_id AND (g.role = 'write' OR repo_tokens.scope = 'read') AND (
        (g.subject_type = repo_tokens.owner_type AND g.subject_id = repo_tokens.owner_id)
        OR (repo_tokens.owner_type = 'agent' AND g.subject_type = 'team' AND EXISTS (SELECT 1 FROM agent_teams a WHERE a.workspace_id = g.workspace_id AND a.id = g.subject_id AND a.status = 'active'
          AND (a.kind = 'all_agents' OR EXISTS (SELECT 1 FROM agent_team_members m WHERE m.team_id = a.id AND m.agent_id = repo_tokens.owner_id))))));
  RETURN OLD;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER repo_tokens_on_member_removed AFTER DELETE ON agent_team_members
FOR EACH ROW EXECUTE FUNCTION enforce_repo_tokens_on_member_removed();
--> statement-breakpoint
CREATE FUNCTION enforce_repo_tokens_on_team_archived() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF NEW.status <> 'active' THEN
    INSERT INTO repo_events (id, workspace_id, repo_id, action, actor_type, actor_id, subject_type, subject_id, detail, created_at)
        SELECT 'rv_' || replace(gen_random_uuid()::text, '-', ''), workspace_id, repo_id, 'repo.token_disabled', CASE owner_type WHEN 'agent' THEN 'agent' ELSE 'member' END, owner_id, owner_type, owner_id, scope, ((extract(epoch from transaction_timestamp()) * 1000)::bigint)
        FROM repo_tokens WHERE expires_at > ((extract(epoch from transaction_timestamp()) * 1000)::bigint) AND revoked_at IS NULL AND workspace_id = OLD.workspace_id AND owner_type = 'agent'
        AND NOT EXISTS (SELECT 1 FROM repos r WHERE r.id = repo_tokens.repo_id AND r.owner_type = repo_tokens.owner_type AND r.owner_id = repo_tokens.owner_id)
        AND NOT EXISTS (SELECT 1 FROM repo_grants g WHERE g.repo_id = repo_tokens.repo_id AND (g.role = 'write' OR repo_tokens.scope = 'read') AND (
          (g.subject_type = repo_tokens.owner_type AND g.subject_id = repo_tokens.owner_id)
          OR (repo_tokens.owner_type = 'agent' AND g.subject_type = 'team' AND EXISTS (SELECT 1 FROM agent_teams a WHERE a.workspace_id = g.workspace_id AND a.id = g.subject_id AND a.status = 'active'
            AND (a.kind = 'all_agents' OR EXISTS (SELECT 1 FROM agent_team_members m WHERE m.team_id = a.id AND m.agent_id = repo_tokens.owner_id))))));
      UPDATE repo_tokens SET revoked_at = ((extract(epoch from transaction_timestamp()) * 1000)::bigint) WHERE revoked_at IS NULL AND workspace_id = OLD.workspace_id AND owner_type = 'agent'
        AND NOT EXISTS (SELECT 1 FROM repos r WHERE r.id = repo_tokens.repo_id AND r.owner_type = repo_tokens.owner_type AND r.owner_id = repo_tokens.owner_id)
        AND NOT EXISTS (SELECT 1 FROM repo_grants g WHERE g.repo_id = repo_tokens.repo_id AND (g.role = 'write' OR repo_tokens.scope = 'read') AND (
          (g.subject_type = repo_tokens.owner_type AND g.subject_id = repo_tokens.owner_id)
          OR (repo_tokens.owner_type = 'agent' AND g.subject_type = 'team' AND EXISTS (SELECT 1 FROM agent_teams a WHERE a.workspace_id = g.workspace_id AND a.id = g.subject_id AND a.status = 'active'
            AND (a.kind = 'all_agents' OR EXISTS (SELECT 1 FROM agent_team_members m WHERE m.team_id = a.id AND m.agent_id = repo_tokens.owner_id))))));
  END IF;
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER repo_tokens_on_team_archived AFTER UPDATE OF status ON agent_teams
FOR EACH ROW EXECUTE FUNCTION enforce_repo_tokens_on_team_archived();
--> statement-breakpoint
CREATE FUNCTION enforce_repo_tokens_on_agent_inactive() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF NEW.status <> 'active' THEN
    INSERT INTO repo_events (id, workspace_id, repo_id, action, actor_type, actor_id, subject_type, subject_id, detail, created_at)
        SELECT 'rv_' || replace(gen_random_uuid()::text, '-', ''), workspace_id, repo_id, 'repo.token_disabled', CASE owner_type WHEN 'agent' THEN 'agent' ELSE 'member' END, owner_id, owner_type, owner_id, scope, ((extract(epoch from transaction_timestamp()) * 1000)::bigint)
        FROM repo_tokens WHERE expires_at > ((extract(epoch from transaction_timestamp()) * 1000)::bigint) AND revoked_at IS NULL AND workspace_id = OLD.workspace_id AND owner_type = 'agent' AND owner_id = OLD.id;
      UPDATE repo_tokens SET revoked_at = ((extract(epoch from transaction_timestamp()) * 1000)::bigint) WHERE revoked_at IS NULL AND workspace_id = OLD.workspace_id AND owner_type = 'agent' AND owner_id = OLD.id;
  END IF;
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER repo_tokens_on_agent_inactive AFTER UPDATE OF status ON agents
FOR EACH ROW EXECUTE FUNCTION enforce_repo_tokens_on_agent_inactive();
--> statement-breakpoint
CREATE FUNCTION enforce_api_keys_binding_fixed() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF NEW.agent_id <> OLD.agent_id OR NEW.workspace_id <> OLD.workspace_id THEN
    RAISE EXCEPTION 'key binding is permanent';
  END IF;
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER api_keys_binding_fixed BEFORE UPDATE OF agent_id, workspace_id ON api_keys
FOR EACH ROW EXECUTE FUNCTION enforce_api_keys_binding_fixed();
--> statement-breakpoint
CREATE FUNCTION enforce_workspace_reserved_insert() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.slug, 0));
  IF EXISTS (SELECT 1 FROM workspace_address_changes WHERE previous = NEW.slug)
    OR EXISTS (SELECT 1 FROM workspace_reservations WHERE slug = NEW.slug) THEN
    RAISE EXCEPTION 'reserved address';
  END IF;
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER workspace_reserved_insert BEFORE INSERT ON workspaces
FOR EACH ROW EXECUTE FUNCTION enforce_workspace_reserved_insert();
--> statement-breakpoint
CREATE FUNCTION enforce_workspace_change_address() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.slug, 0));
  PERFORM id FROM workspaces WHERE id = NEW.workspace_id FOR UPDATE;
  IF NOT EXISTS (
      SELECT 1 FROM workspaces WHERE id = NEW.workspace_id AND status = 'active' AND slug = NEW.previous
    ) OR NEW.slug = NEW.previous THEN
      RAISE EXCEPTION 'address changed';
    END IF;
    IF EXISTS (
      SELECT 1 FROM workspace_address_changes WHERE workspace_id = NEW.workspace_id AND changed_at > NEW.changed_at - 86400000
    ) THEN
      RAISE EXCEPTION 'address cooling down';
    END IF;
    IF EXISTS (
      SELECT 1 FROM workspace_address_changes WHERE previous = NEW.slug
    ) OR EXISTS (SELECT 1 FROM workspace_reservations WHERE slug = NEW.slug) THEN
      RAISE EXCEPTION 'reserved address';
    END IF;
    UPDATE workspaces SET slug = NEW.slug WHERE id = NEW.workspace_id;
    UPDATE mailboxes SET address = substr(address, 1, strpos(address, '@') - length(NEW.previous) - 1) || NEW.slug || substr(address, strpos(address, '@'))
      WHERE workspace_id = NEW.workspace_id AND substr(address, strpos(address, '@') - length(NEW.previous) - 1, length(NEW.previous) + 1) = '.' || NEW.previous;
  RETURN NEW;
END
$body$;
--> statement-breakpoint
CREATE TRIGGER workspace_change_address BEFORE INSERT ON workspace_address_changes
FOR EACH ROW EXECUTE FUNCTION enforce_workspace_change_address();
