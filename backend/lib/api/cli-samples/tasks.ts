import type { CliSamples } from "./cli-samples-type";

/** CLI samples of task lists and tasks. `--agent` names whose tasks (default: yours); only that agent and workspace admins change them. */
export const TASK_SAMPLES: CliSamples = {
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
};
