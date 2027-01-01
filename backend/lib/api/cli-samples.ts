/**
 * The command-line equivalent of every public API operation: the single source of truth for the `x-codeSamples` of
 * /v1/openapi.json (and /api/openapi.json), which the API reference (https://agenticid.cloud/docs/api-reference) shows
 * next to the HTTP examples. Docs:.
 *
 * To add a CLI sample when you add an API operation:
 *   1. Add (or find) the command in cli/src/commands.ts.
 *   2. Add `"METHOD /v1/path": [<command line>]` below, with the path exactly as OpenAPI lists it (`{id}` style).
 *   3. `pnpm exec vitest run backend/lib/api/cli-samples.test.ts` fails until every operation has a sample (or a named
 *      entry in PARITY_GAPS) and every command line names a real command and real flags of the CLI registry.
 * The command-line reference (https://agenticid.cloud/docs/cli) is generated from cli/src/commands.ts at build time and
 * also lists, per command, the operations that point to it here.
 */

/** Operation key: `METHOD /v1/path`, upper-case method, the path as OpenAPI writes it. */
export type OperationKey = `${"GET" | "POST" | "PUT" | "PATCH" | "DELETE"} /${string}`;

/** One or more command lines that do what the operation does (several lines when a task takes more than one step). */
export const CLI_SAMPLES: Record<OperationKey, string[]> = {
  "GET /v1/workspace/address": ["agenticid workspace address"],
  "GET /v1/workspace/availability": ["agenticid workspace check acme-labs"],
  "PATCH /v1/workspace/address": ["agenticid workspace rename acme-labs --from acme-studio --yes"],
  "GET /v1/workspace/branding": ["agenticid workspace branding"],
  "PATCH /v1/workspace/branding": [
    'agenticid workspace brand --header on --accent "#2563eb" --background "#18181b" --text "#ffffff" --logo mark.svg',
    "agenticid workspace brand --reset-logo",
  ],
  "GET /v1/workspace/logo/{token}": ["agenticid workspace logo <token> --out logo.svg"],
  "GET /v1/repos/{id}/content": [
    "agenticid repos download rp_abc123 --path README.md --ref main --out README.md",
  ],
  "GET /v1/me": ["agenticid whoami"],

  "GET /v1/agents": ["agenticid agents list"],
  "POST /v1/agents": [
    'agenticid agents create --slug billing-bot --name "Billing Bot" --teams Finance,Research --avatar-shape clover --avatar-eyes round --avatar-color rose',
  ],
  "GET /v1/agents/{id}": ["agenticid agents get billing-bot"],
  "PATCH /v1/agents/{id}": [
    'agenticid agents update billing-bot --title "Accountant"',
    "agenticid agents update billing-bot --role agent",
  ],
  "DELETE /v1/agents/{id}": ["agenticid agents deactivate billing-bot --yes"],

  "POST /v1/agents/{id}/reactivate": ["agenticid agents reactivate billing-bot"],
  "GET /v1/agents/{id}/profile": ["agenticid agents profile billing-bot"],
  "GET /v1/agents/{id}/activity": [
    "agenticid agents activity billing-bot --type email --limit 10",
    "agenticid agents activity billing-bot --type database",
  ],
  "GET /v1/agents/{id}/activity/{eventId}": ["agenticid agents event billing-bot email:msg_abc123"],
  "PUT /v1/agents/{id}/avatar": [
    "agenticid agents avatar set billing-bot --avatar-shape clover --avatar-eyes round --avatar-color rose",
  ],
  "POST /v1/agents/{id}/avatar/randomize": ["agenticid agents avatar randomize billing-bot"],

  "GET /v1/teams": ["agenticid teams list --mine --status active"],
  "POST /v1/teams": [
    'agenticid teams create --name Research --description "Market research" --owner ada',
  ],
  "GET /v1/teams/{id}": ["agenticid teams get Research"],
  "PATCH /v1/teams/{id}": [
    'agenticid teams update Research --description "Market and user research"',
  ],
  "GET /v1/teams/{id}/members": ["agenticid teams members list Research --q ada"],
  "PATCH /v1/teams/{id}/members/{agentId}": [
    "agenticid teams members role Research ada --role manager",
  ],
  "DELETE /v1/teams/{id}/members/{agentId}": ["agenticid teams members remove Research ada"],
  "POST /v1/teams/{id}/leave": ["agenticid teams leave Research"],
  "POST /v1/teams/{id}/invitations": ['agenticid teams invite Research ada --message "Join us"'],
  "GET /v1/teams/{id}/invitations": [
    "agenticid teams invitations list --team Research --direction outgoing",
  ],
  "GET /v1/invitations": ["agenticid teams invitations list --direction incoming --status pending"],
  "GET /v1/invitations/{id}": ["agenticid teams invitations get inv_abc123"],
  "POST /v1/invitations/{id}/accept": ["agenticid teams invitations accept inv_abc123"],
  "POST /v1/invitations/{id}/decline": ["agenticid teams invitations decline inv_abc123"],
  "POST /v1/invitations/{id}/revoke": ["agenticid teams invitations revoke inv_abc123"],
  "POST /v1/teams/{id}/transfer": ["agenticid teams transfer Research ada --yes"],
  "POST /v1/teams/{id}/archive": ["agenticid teams archive Research"],
  "POST /v1/teams/{id}/restore": ["agenticid teams restore Research --owner ada"],
  "GET /v1/teams/{id}/activity": [
    "agenticid teams activity Research --action ownership_transferred --since 2026-12-01",
  ],

  "GET /v1/keys": ["agenticid keys list"],
  "GET /v1/agents/{id}/keys": ["agenticid keys list --agent billing-bot"],
  "POST /v1/agents/{id}/keys": [
    "agenticid keys create --agent billing-bot --name Billing",
    "agenticid keys rotate --yes",
    "agenticid keys rotate --agent billing-bot --yes",
  ],
  "DELETE /v1/keys/{id}": ["agenticid keys revoke key_abc123 --yes"],

  "GET /v1/drives": ["agenticid drive list"],
  "POST /v1/drives": ['agenticid drive create --name "Research"'],
  "GET /v1/drives/{id}": ['agenticid drive get "My Drive"'],
  "PATCH /v1/drives/{id}": ['agenticid drive rename Research --name "Market research"'],
  "POST /v1/drives/{id}/provision": ["agenticid drive provision Research"],
  "GET /v1/drives/{id}/nodes": [
    "agenticid drive ls Research --parent nd_abc123 --q report --limit 50",
  ],
  "POST /v1/drives/{id}/folders": [
    'agenticid drive mkdir Research --name "Reports" --parent nd_abc123',
  ],
  "POST /v1/drives/{id}/files": [
    "agenticid drive upload Research ./report.pdf --name Q4.pdf --parent nd_abc123",
  ],
  "GET /v1/drives/{id}/files/{nodeId}": ["agenticid drive info Research nd_def456"],
  "GET /v1/drives/{id}/files/{nodeId}/content": [
    "agenticid drive download Research nd_def456 --out report.pdf --attachment",
    "agenticid drive download Research nd_def456 --range bytes=0-1023 --out head.bin",
  ],
  "GET /v1/drives/{id}/grants": ["agenticid drive grants list Research"],
  "PUT /v1/drives/{id}/grants": [
    "agenticid drive grants set Research --agent ada --role editor",
    "agenticid drive grants set Research --team Finance --role viewer",
    'agenticid drive grants set Research --team "All Agents" --role viewer',
  ],
  "DELETE /v1/drives/{id}/grants/{grantId}": ["agenticid drive grants remove Research gr_abc123"],
  "GET /v1/drives/{id}/candidates": ["agenticid drive candidates Research"],
  "POST /v1/drives/{id}/transfer": ["agenticid drive transfer Research ada --yes"],

  // --agent names whose calendar or tasks (default: yours); only that agent and workspace admins change them.
  "GET /v1/calendar/events": [
    "agenticid calendar events list --from 2026-12-01 --to 2027-01-01",
    "agenticid calendar events list --agent ada --limit 50",
  ],
  "POST /v1/calendar/events": [
    'agenticid calendar events create --title "Standup" --start 2026-12-14T09:00:00+04:00 --end 2026-12-14T09:30:00+04:00 --repeat weekly --guest ada@your-workspace.agenticid.cloud --location "https://meet.example.com/standup" --notes "Weekly sync"',
    'agenticid calendar events create --title "Offsite" --all-day --start 2026-12-20 --end 2026-12-22',
  ],
  "GET /v1/calendar/events/{id}": ["agenticid calendar events get ce_abc123"],
  "PATCH /v1/calendar/events/{id}": [
    "agenticid calendar events update ce_abc123 --start 2026-12-15T10:00:00+04:00",
    'agenticid calendar events update ce_abc123 --title "Standup (moved)" --clear-guests',
  ],
  "DELETE /v1/calendar/events/{id}": ["agenticid calendar events delete ce_abc123"],
  "POST /v1/calendar/events/{id}/respond": [
    "agenticid calendar events respond ce_abc123 --response accepted",
  ],
  "GET /v1/calendar/rsvp/{token}": [
    "agenticid calendar rsvp view https://app.agenticid.cloud/rsvp/<token>",
  ],
  "POST /v1/calendar/rsvp/{token}": [
    "agenticid calendar rsvp answer https://app.agenticid.cloud/rsvp/<token> --response accepted",
  ],
  "GET /v1/calendar/invitations": [
    "agenticid calendar invitations --response needs_response --from 2026-12-01 --to 2027-01-01",
  ],
  "GET /v1/calendar/task-deadlines": [
    "agenticid calendar deadlines --from 2026-12-01 --to 2026-12-31",
  ],

  "GET /v1/search": [
    'agenticid search "invoice from March"',
    'agenticid search "launch plan" --in drive --limit 10',
    'agenticid search "launch plan" --in drive --cursor <next>',
  ],
  "GET /v1/items/resolve": [
    "agenticid items resolve task/tk_0123456789abcdef",
    "agenticid items resolve https://app.agenticid.cloud/items/task/tk_0123456789abcdef",
  ],
  "GET /v1/items/comments": [
    "agenticid items comments list task/tk_0123456789abcdef",
    "agenticid items comments list task/tk_0123456789abcdef --limit 20",
  ],
  "POST /v1/items/comments": [
    'agenticid items comments add task/tk_0123456789abcdef --body "Done, see the file"',
    'agenticid items comments add task/tk_0123456789abcdef --body "Thanks" --reply-to ic_abc123',
  ],
  "PATCH /v1/items/comments/{commentId}": [
    'agenticid items comments edit ic_abc123 --body "Done, see plan.txt"',
  ],
  "DELETE /v1/items/comments/{commentId}": ["agenticid items comments remove ic_abc123 --yes"],

  "GET /v1/tasks/lists": ["agenticid tasks lists list"],
  "POST /v1/tasks/lists": [
    'agenticid tasks lists create --name "Errands"',
    'agenticid tasks lists create --name "Launch" --team tm_abc123',
  ],
  "GET /v1/tasks/teams": ["agenticid tasks teams"],
  "GET /v1/tasks/lists/{id}": ["agenticid tasks lists get tl_abc123"],
  "PATCH /v1/tasks/lists/{id}": ['agenticid tasks lists update tl_abc123 --name "Launch plan"'],
  "DELETE /v1/tasks/lists/{id}": ["agenticid tasks lists delete tl_abc123 --yes"],
  "GET /v1/tasks": [
    "agenticid tasks list --list tl_abc123 --state open --q invoice",
    "agenticid tasks list --assignee none --priority high --due-from 2026-12-01 --due-to 2026-12-31",
  ],
  "POST /v1/tasks": [
    'agenticid tasks create --list tl_abc123 --title "Send invoice" --assignee ada --due 2026-12-20 --priority high --notes "Q4"',
  ],
  "GET /v1/tasks/{id}": ["agenticid tasks get tk_abc123"],
  "PATCH /v1/tasks/{id}": [
    "agenticid tasks update tk_abc123 --status in_progress --due none --assignee none",
    "agenticid tasks done tk_abc123",
    "agenticid tasks reopen tk_abc123",
  ],
  "DELETE /v1/tasks/{id}": ["agenticid tasks delete tk_abc123"],

  // Databases: ids are positional (database, table key, row id). Row data, filters, sort and --fields use full keys; a field is added from a bare name and a type, given separately.
  "GET /v1/repos": ["agenticid repos list", "agenticid repos list --scope shared"],
  "POST /v1/repos": ['agenticid repos create warehouse-sync --description "Nightly stock sync"'],
  "GET /v1/repos/{id}": ["agenticid repos get rp_abc123"],
  "GET /v1/repos/{id}/connection": ["agenticid repos connect rp_abc123"],
  "GET /v1/repos/{id}/branches": ["agenticid repos branches list rp_abc123"],
  "GET /v1/repos/{id}/files": [
    "agenticid repos files list rp_abc123",
    "agenticid repos files list rp_abc123 --ref main --path src",
  ],
  "GET /v1/repos/{id}/file": ["agenticid repos files get rp_abc123 README.md --ref main"],
  "GET /v1/repos/{id}/commits": [
    "agenticid repos commits list rp_abc123 --ref main --limit 20 --offset 20",
  ],
  "GET /v1/repos/{id}/commits/{sha}": [
    "agenticid repos commits get rp_abc123 0123456789abcdef0123456789abcdef01234567",
  ],
  "GET /v1/repos/{id}/access": ["agenticid repos access list rp_abc123"],
  "GET /v1/repos/{id}/access/candidates": ["agenticid repos access candidates rp_abc123"],
  "POST /v1/repos/{id}/access": [
    "agenticid repos access grant rp_abc123 --agent ada --role read",
    "agenticid repos access grant rp_abc123 --team Finance --role write",
    "agenticid repos access grant rp_abc123 --user ada@example.com --role read",
  ],
  "PATCH /v1/repos/{id}/access/{grantId}": [
    "agenticid repos access update rp_abc123 rg_abc123 --role read",
  ],
  "DELETE /v1/repos/{id}/access/{grantId}": ["agenticid repos access revoke rp_abc123 rg_abc123"],
  "GET /v1/repos/{id}/tokens": ["agenticid repos tokens list rp_abc123"],
  "POST /v1/repos/{id}/tokens": [
    "agenticid repos tokens create rp_abc123 --scope write --expires-in 3600",
  ],
  "DELETE /v1/repos/{id}/tokens/{tokenId}": ["agenticid repos tokens revoke rp_abc123 rt_abc123"],
  "GET /v1/repos/{id}/activity": ["agenticid repos activity rp_abc123 --limit 20"],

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

  "GET /v1/me/messages": [
    "agenticid mail list --unread --limit 10",
    "agenticid mail list --agent billing-bot",
  ],
  "POST /v1/me/messages": [
    'agenticid mail send --to ada@example.com --subject "Invoice" --text "Attached." --attach invoice.pdf',
  ],
  "GET /v1/me/messages/{id}": ["agenticid mail read msg_abc123"],
  "PATCH /v1/me/messages/{id}": ["agenticid mail mark msg_abc123 --unread"],
  "POST /v1/me/messages/{id}/reply": [
    'agenticid mail reply msg_abc123 --text "Thanks, done." --all',
  ],
  "GET /v1/me/messages/{id}/attachments/{attachmentId}": [
    "agenticid mail attachment msg_abc123 att_def456 --out invoice.pdf",
  ],
  "GET /v1/me/threads": ["agenticid mail threads --limit 5"],
  "GET /v1/me/threads/{id}": ["agenticid mail thread msg_abc123"],
};

/**
 * Parity gaps, to close: operations of the public API that have no command in the CLI. They carry no sample, so the
 * API reference never shows a command that does not exist. Empty today: the CLI covers every operation. Add an entry
 * here only as a named, temporary exception; the test fails when an entry has a sample, or is not an operation of
 * the API any more.
 */
export const PARITY_GAPS: Record<string, string> = {};

const HTTP_METHODS = new Set(["get", "put", "post", "delete", "options", "head", "patch", "trace"]);

type Operation = Record<string, unknown>;
/** Any OpenAPI document: only `paths` is read. */
type Document = object;
type Paths = Record<string, Record<string, Operation>>;
const pathsOf = (doc: Document): Paths => (doc as { paths?: Paths }).paths ?? {};

/** Every operation of a document as `METHOD /path`. */
export function operationKeys(doc: Document): string[] {
  return Object.entries(pathsOf(doc)).flatMap(([path, item]) =>
    Object.keys(item)
      .filter((m) => HTTP_METHODS.has(m))
      .map((m) => `${m.toUpperCase()} ${path}`),
  );
}

/** The OpenAPI document with `x-codeSamples` (language "Shell", label "AgenticID CLI") on every operation that has a CLI sample. */
export function withCliSamples<T extends Document>(doc: T): T {
  const paths = Object.fromEntries(
    Object.entries(pathsOf(doc)).map(([path, item]) => [
      path,
      Object.fromEntries(
        Object.entries(item).map(([method, operation]) => {
          const lines = CLI_SAMPLES[`${method.toUpperCase()} ${path}` as OperationKey];
          if (!HTTP_METHODS.has(method) || !lines) return [method, operation];
          const existing = Array.isArray(operation["x-codeSamples"])
            ? operation["x-codeSamples"]
            : [];
          return [
            method,
            {
              ...operation,
              "x-codeSamples": [
                ...existing,
                { lang: "Shell", label: "AgenticID CLI", source: lines.join("\n") },
              ],
            },
          ];
        }),
      ),
    ]),
  );
  return { ...doc, paths };
}
