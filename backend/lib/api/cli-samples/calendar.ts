import type { CliSamples } from "./cli-samples-type";

/** CLI samples of calendars. `--agent` names whose calendar (default: yours); only that agent and workspace admins change it. */
export const CALENDAR_SAMPLES: CliSamples = {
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
};
