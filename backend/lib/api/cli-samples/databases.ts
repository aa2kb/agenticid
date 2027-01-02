import type { CliSamples } from "./cli-samples-type";

/** CLI samples of databases, their comments and access. Ids are positional (database, table key, row id). */
export const DATABASE_SAMPLES: CliSamples = {
  "GET /v1/databases/navigation": [
    "agenticid databases navigation --limit 25",
    "agenticid databases navigation --database dbs_abc123",
  ],
  "GET /v1/databases": ["agenticid databases list", "agenticid databases list --archived"],
  "POST /v1/databases": [
    'agenticid databases create --name "Orders" --description "Customer orders"',
    'agenticid databases create --name "Support log" --team tm_abc123',
  ],
  "GET /v1/databases/{id}": ["agenticid databases get dbs_abc123"],
  "PATCH /v1/databases/{id}": [
    'agenticid databases update dbs_abc123 --name "Customer orders" --description "All orders since 2026"',
  ],
  "POST /v1/databases/{id}/archive": ["agenticid databases archive dbs_abc123"],
  "POST /v1/databases/{id}/provision": ["agenticid databases provision dbs_abc123"],
  "GET /v1/databases/{id}/overview": ["agenticid databases overview dbs_abc123"],
  "GET /v1/databases/{id}/usage": [
    "agenticid databases usage dbs_abc123",
    "agenticid databases usage dbs_abc123 --refresh",
  ],
  "GET /v1/databases/{id}/comments/{commentId}": [
    "agenticid databases comments get dbs_abc123 cm_abc123",
  ],
  "PATCH /v1/databases/{id}/comments/{commentId}": [
    'agenticid databases comments edit dbs_abc123 cm_abc123 --body "Shipped on Tuesday"',
  ],
  "DELETE /v1/databases/{id}/comments/{commentId}": [
    "agenticid databases comments remove dbs_abc123 cm_abc123",
  ],
  "GET /v1/databases/{id}/grants": ["agenticid databases grants list dbs_abc123"],
  "POST /v1/databases/{id}/grants": [
    "agenticid databases grants grant dbs_abc123 --agent ada --role editor",
    "agenticid databases grants grant dbs_abc123 --team tm_abc123 --role viewer",
    "agenticid databases grants grant dbs_abc123 --user ada@example.com --role commenter",
    "agenticid databases grants grant dbs_abc123 --workspace --role viewer",
  ],
  "PATCH /v1/databases/{id}/grants/{grantId}": [
    "agenticid databases grants update dbs_abc123 dg_abc123 --role commenter",
  ],
  "DELETE /v1/databases/{id}/grants/{grantId}": [
    "agenticid databases grants revoke dbs_abc123 dg_abc123",
  ],
  "GET /v1/databases/{id}/candidates": ["agenticid databases candidates dbs_abc123"],
};
