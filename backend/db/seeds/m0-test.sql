-- M0 test recipient (local only; not a migration). Safe to run again.
INSERT INTO workspaces (id, slug, name, mail_domain, status, created_at)
VALUES ('ws_sampletenant', 'sampletenant', 'Sample Tenant', 'mail.agenticid.cloud', 'active', (extract(epoch from now()) * 1000)::bigint) ON CONFLICT DO NOTHING;
INSERT INTO agents (id, workspace_id, slug, display_name, status, created_at)
VALUES ('ag_m0_test', 'ws_sampletenant', 'test', 'M0 test', 'active', (extract(epoch from now()) * 1000)::bigint) ON CONFLICT DO NOTHING;
INSERT INTO mailboxes (id, workspace_id, agent_id, address, status, created_at)
VALUES ('mb_m0_test', 'ws_sampletenant', 'ag_m0_test', 'test.sampletenant@mail.agenticid.cloud', 'active', (extract(epoch from now()) * 1000)::bigint) ON CONFLICT DO NOTHING;
