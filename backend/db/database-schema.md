# Database schema

Generated from `db/schema.ts` by `pnpm run db:diagram`. Do not edit by hand.
Clerk handles sign-in and sessions; users links each Clerk user (clerk_user_id) to our id.

```mermaid
erDiagram
    agent_teams ||--o{ agent_team_invitations : "workspace_id"
    agents ||--o{ agent_team_invitations : "workspace_id"
    agent_teams ||--o{ agent_team_members : "workspace_id"
    agents ||--o{ agent_team_members : "workspace_id"
    workspaces ||--o{ agent_teams : "workspace_id"
    workspaces ||--o{ agents : "workspace_id"
    agents ||--o{ api_keys : "workspace_id"
    messages ||--o{ attachments : "workspace_id"
    workspaces ||--o{ audit_log : "workspace_id"
    agents ||--o{ calendar_events : "workspace_id"
    calendar_events ||--o{ calendar_guests : "workspace_id"
    databases ||--o{ database_grants : "workspace_id"
    databases ||--o{ database_instances : "workspace_id"
    workspaces ||--o{ databases : "workspace_id"
    agents ||--o{ databases : "workspace_id"
    drives ||--o{ drive_buckets : "workspace_id"
    drives ||--o{ drive_grants : "workspace_id"
    drives ||--o{ drive_nodes : "workspace_id"
    workspaces ||--o{ drives : "workspace_id"
    agents ||--o{ drives : "workspace_id"
    workspaces ||--o{ item_comments : "workspace_id"
    agents ||--o{ mailboxes : "workspace_id"
    agents ||--o{ messages : "workspace_id"
    mailboxes ||--o{ messages : "workspace_id"
    repos ||--o{ repo_grants : "workspace_id"
    repos ||--o{ repo_tokens : "workspace_id"
    workspaces ||--o{ repos : "workspace_id"
    workspaces ||--o{ search_events : "workspace_id"
    workspaces ||--o{ search_indexes : "workspace_id"
    search_indexes ||--o{ search_items : "index_id"
    drives ||--o{ search_pdfs : "workspace_id"
    agents ||--o{ task_lists : "workspace_id"
    agent_teams ||--o{ task_lists : "workspace_id"
    task_lists ||--o{ tasks : "workspace_id"
    agent_teams ||--o{ team_events : "workspace_id"
    workspaces ||--o{ workspace_address_changes : "workspace_id"
    workspaces ||--o{ workspace_branding : "workspace_id"

    access_requests {
        text id PK
        text email UK
        text name
        text company
        text note
        bigint created_at
        bigint updated_at
    }
    agent_team_invitations {
        text id PK
        text workspace_id FK
        text team_id FK
        text agent_id FK
        text invited_by_type
        text invited_by_id
        text message
        text status
        bigint created_at
        bigint expires_at
        bigint responded_at "nullable"
    }
    agent_team_members {
        text workspace_id FK
        text team_id PK, FK, UK
        text agent_id PK, FK
        text role
        bigint created_at
    }
    agent_teams {
        text id PK
        text workspace_id FK, UK
        text name
        text name_key
        text description
        text kind
        text status
        bigint created_at
        bigint updated_at
        bigint archived_at "nullable"
    }
    agents {
        text id PK
        text workspace_id FK
        text slug
        text display_name
        text title
        text team
        text manager_id "nullable"
        text status
        text role
        text permissions
        boolean can_create_teams
        text avatar_shape
        text avatar_eyes
        text avatar_color
        bigint created_at
    }
    api_keys {
        text id PK
        text workspace_id FK
        text agent_id FK
        text hash UK
        text name
        text prefix
        text scopes
        bigint created_at
        bigint last_used_at "nullable"
        bigint revoked_at "nullable"
    }
    attachments {
        text id PK
        text workspace_id FK
        text message_id FK
        text filename
        text content_type
        bigint size_bytes
        text r2_key UK
    }
    audit_log {
        text id PK
        text workspace_id FK
        text actor_type
        text actor_id
        text action
        text target_type
        text target_id
        bigint created_at
    }
    calendar_events {
        text id PK
        text workspace_id FK
        text owner_agent_id FK
        text title
        text notes
        text location
        boolean all_day
        bigint starts_at
        bigint ends_at
        text repeat
        bigint created_at
        bigint updated_at
    }
    calendar_guests {
        text id PK
        text workspace_id FK
        text event_id FK
        text email
        text agent_id "nullable"
        text response
        text delivery
        text rsvp_token UK "nullable"
        bigint invited_at
        bigint responded_at "nullable"
    }
    clerk_directory {
        text instance_id PK
        bigint received_at "nullable"
        bigint reconciled_at "nullable"
    }
    clerk_memberships {
        text id PK
        text org_id
        text clerk_user_id
        text role
        bigint clerk_updated_at
        bigint deleted_at "nullable"
    }
    clerk_organizations {
        text id PK
        text name
        bigint clerk_updated_at
        bigint deleted_at "nullable"
    }
    database_events {
        text id PK
        text workspace_id
        text database_id
        text action
        text actor_type
        text actor_id
        text table_key
        text record_id
        text detail
        bigint created_at
    }
    database_grants {
        text id PK
        text workspace_id FK
        text database_id FK
        text subject_type
        text subject_id
        text role
        text granted_by_agent_id
        bigint created_at
        bigint updated_at
    }
    database_instances {
        text id PK
        text workspace_id FK
        text database_id FK, UK
        text team_uuid
        text instance_uuid
        text logical_key UK
        text physical_name UK
        text d1_uuid "nullable"
        text status
        integer attempts
        text last_error
        bigint size_bytes "nullable"
        bigint size_measured_at "nullable"
        bigint created_at
        bigint updated_at
        bigint ready_at "nullable"
    }
    databases {
        text id PK
        text workspace_id FK
        text team_id "nullable"
        text scope_key
        text name
        text name_key
        text description
        text creator_agent_id FK
        text status
        bigint created_at
        bigint updated_at
        bigint archived_at "nullable"
    }
    drive_buckets {
        text id PK
        text workspace_id FK
        text drive_id FK, UK
        text team_uuid
        text bucket_uuid
        text logical_key UK
        text physical_name UK
        text status
        integer attempts
        text last_error
        bigint created_at
        bigint updated_at
        bigint ready_at "nullable"
    }
    drive_grants {
        text id PK
        text workspace_id FK
        text drive_id FK
        text subject_type
        text subject_id
        text role
        text granted_by_agent_id
        bigint created_at
    }
    drive_nodes {
        text id PK
        text workspace_id FK
        text drive_id FK
        text parent_id
        text kind
        text name
        text name_key
        text content_type
        bigint size_bytes
        text object_key
        text created_by_agent_id
        bigint created_at
        bigint updated_at
    }
    drives {
        text id PK
        text workspace_id FK
        text kind
        text name
        text owner_agent_id FK
        bigint created_at
        bigint updated_at
    }
    item_comments {
        text id PK
        text workspace_id FK
        text item_kind
        text item_ref
        text parent_id "nullable"
        text author_type
        text author_id
        text body
        bigint created_at
        bigint edited_at "nullable"
        bigint removed_at "nullable"
    }
    mailboxes {
        text id PK
        text workspace_id FK
        text agent_id FK
        text address UK
        text status
        bigint created_at
    }
    messages {
        text id PK
        text workspace_id FK
        text agent_id FK
        text mailbox_id FK
        text envelope_from
        text envelope_to
        text from_address
        text from_name
        text subject
        text snippet
        bigint size_bytes
        text raw_key UK
        text message_id_header
        text in_reply_to
        text auth_results
        integer attachment_count
        text direction
        text thread_id
        text to_json
        text cc_json
        text references_header
        text provider_message_id
        bigint received_at
        bigint read_at "nullable"
    }
    planning_events {
        text id PK
        text workspace_id
        text kind
        text action
        text actor_type
        text actor_id
        text subject_agent_id
        text record_id
        bigint created_at
    }
    repo_events {
        text id PK
        text workspace_id
        text repo_id
        text action
        text actor_type
        text actor_id
        text subject_type
        text subject_id
        text detail
        bigint created_at
    }
    repo_grants {
        text id PK
        text workspace_id FK
        text repo_id FK
        text subject_type
        text subject_id
        text role
        bigint created_at
        bigint updated_at
    }
    repo_tokens {
        text id PK
        text workspace_id FK
        text repo_id FK
        text owner_type
        text owner_id
        text scope
        text hash UK
        text prefix
        bigint expires_at
        bigint created_at
        bigint last_used_at "nullable"
        bigint revoked_at "nullable"
    }
    repos {
        text id PK
        text workspace_id FK
        text owner_type
        text owner_id
        text name
        text name_key
        text description
        text default_branch
        bigint created_at
        bigint updated_at
    }
    search_events {
        text id PK
        text workspace_id FK
        text actor_type
        text actor_id
        text agent_id
        text scope
        text via
        bigint created_at
    }
    search_indexes {
        text id PK
        text workspace_id FK
        text kind
        text source_id
        text instance UK
        text signature
        text status
        text last_error
        bigint created_at
        bigint updated_at
        bigint synced_at "nullable"
        text spec
        text fill_after
        bigint filled_at "nullable"
        text sweep_after
        bigint swept_at "nullable"
        integer verify_page
    }
    search_items {
        text index_id PK, FK
        text item_key PK
        text item_id
        text hash
        bigint sent_at
    }
    search_outbox {
        text workspace_id PK
        text source PK
        text item_key PK
        integer seq
        integer attempts
        bigint next_attempt_at
        text last_error
        bigint created_at
    }
    search_pdfs {
        text node_id PK
        text workspace_id FK
        text drive_id FK
        text status
        jsonb ranges
        integer attempts
        bigint updated_at
    }
    task_lists {
        text id PK
        text workspace_id FK
        text name
        text name_key
        text owner_agent_id FK
        text team_id FK "nullable"
        bigint created_at
        bigint updated_at
    }
    tasks {
        text id PK
        text workspace_id FK
        text list_id FK
        text title
        text notes
        text assignee_agent_id "nullable"
        text due_date "nullable"
        text status
        text priority
        text created_by_agent_id
        bigint created_at
        bigint updated_at
        bigint completed_at "nullable"
    }
    team_events {
        text id PK
        text workspace_id FK
        text team_id FK
        text actor_type
        text actor_id
        text action
        text subject_agent_id
        text detail
        bigint created_at
    }
    users {
        text id PK
        text clerk_user_id UK "nullable"
        text email UK
        boolean banned
        boolean locked
        bigint clerk_updated_at "nullable"
        bigint deleted_at "nullable"
        bigint invalid_before "nullable"
        text first_name
        text last_name
        bigint created_at
        bigint updated_at
    }
    workspace_address_changes {
        text previous PK
        text workspace_id FK
        text slug
        bigint changed_at
    }
    workspace_branding {
        text workspace_id PK, FK
        boolean custom_colors
        boolean public_header
        text accent
        text header_background
        text header_text
        text logo_token UK "nullable"
        text logo "nullable"
        text revision
    }
    workspace_reservations {
        text slug PK
    }
    workspaces {
        text id PK
        text slug UK
        text name
        text clerk_org_id UK "nullable"
        text mail_domain
        text status
        text team_uuid UK "nullable"
        bigint created_at
        text created_by_user_id "nullable"
    }
```
