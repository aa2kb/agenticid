import type { CliSamples } from "./cli-samples-type";

/** CLI samples of the tables, fields and rows of a database. Ids are positional (database, table key, row id). Row data, filters, sort and --fields use full keys; a field is added from a bare name and a type, given separately. */
export const DATABASE_TABLE_SAMPLES: CliSamples = {
  "GET /v1/databases/{id}/tables": ["agenticid databases tables list dbs_abc123"],
  "POST /v1/databases/{id}/tables": [
    "agenticid databases tables create dbs_abc123 --key orders --label Orders --field customer:short_text:required --field units:integer",
    `agenticid databases tables create dbs_abc123 --key tickets --fields-json '[{"name":"status","type":"single_select","settings":{"options":[{"key":"new","label":"New"},{"key":"done","label":"Done"}]}}]'`,
  ],
  "GET /v1/databases/{id}/tables/{table}": ["agenticid databases tables get dbs_abc123 orders"],
  "PATCH /v1/databases/{id}/tables/{table}": [
    'agenticid databases tables update dbs_abc123 orders --label "Customer orders" --updated-at 1765540800000',
  ],
  "POST /v1/databases/{id}/tables/{table}/archive": [
    "agenticid databases tables archive dbs_abc123 orders",
  ],
  "GET /v1/databases/{id}/tables/{table}/fields": [
    "agenticid databases fields list dbs_abc123 orders",
    "agenticid databases fields list dbs_abc123 orders --archived",
  ],
  "POST /v1/databases/{id}/tables/{table}/fields": [
    "agenticid databases fields add dbs_abc123 orders --name contact_email --type email --required --default orders@example.com",
    'agenticid databases fields add dbs_abc123 orders --name status --type single_select --option new:New --option done:Done --label "Order status"',
    "agenticid databases fields add dbs_abc123 orders --name customer --type relation --table customers",
  ],
  "GET /v1/databases/{id}/tables/{table}/fields/{field}": [
    "agenticid databases fields get dbs_abc123 orders contact_email__email",
  ],
  "PATCH /v1/databases/{id}/tables/{table}/fields/{field}": [
    "agenticid databases fields update dbs_abc123 orders units__integer --type decimal --preview",
    "agenticid databases fields update dbs_abc123 orders units__integer --type decimal --clear-invalid --updated-at 1765540800000",
    'agenticid databases fields update dbs_abc123 orders contact_email__email --name billing_email --label "Billing email" --optional --updated-at 1765540800000',
  ],
  "POST /v1/databases/{id}/tables/{table}/fields/{field}/archive": [
    "agenticid databases fields archive dbs_abc123 orders contact_email__email",
  ],
  "GET /v1/databases/{id}/tables/{table}/rows": [
    "agenticid databases rows list dbs_abc123 orders --limit 20 --sort -created_at --filter units__integer:gte:10 --filter status__select:in:new,done",
    "agenticid databases rows list dbs_abc123 orders --search acme --fields customer__text,units__integer --archived",
    "agenticid databases rows list dbs_abc123 orders --all",
  ],
  "POST /v1/databases/{id}/tables/{table}/rows": [
    "agenticid databases rows add dbs_abc123 orders --set customer__text=Acme --set units__integer=12",
    `agenticid databases rows add dbs_abc123 orders --data '{"customer__text":"Acme","units__integer":12}'`,
  ],
  "GET /v1/databases/{id}/tables/{table}/rows/{row}": [
    "agenticid databases rows get dbs_abc123 orders rec_abc123",
  ],
  "PATCH /v1/databases/{id}/tables/{table}/rows/{row}": [
    "agenticid databases rows update dbs_abc123 orders rec_abc123 --set units__integer=14 --version 1",
  ],
  "POST /v1/databases/{id}/tables/{table}/rows/{row}/archive": [
    "agenticid databases rows archive dbs_abc123 orders rec_abc123",
  ],
  "GET /v1/databases/{id}/tables/{table}/rows/{row}/timeline": [
    "agenticid databases timeline dbs_abc123 orders rec_abc123",
    "agenticid databases timeline dbs_abc123 orders rec_abc123 --filter comments --limit 20",
  ],
  "POST /v1/databases/{id}/tables/{table}/rows/{row}/comments": [
    'agenticid databases comments add dbs_abc123 orders rec_abc123 --body "Shipped on Monday"',
  ],
};
