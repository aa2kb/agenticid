import type { CliSamples } from "./cli-samples-type";

/** CLI samples of teams, members and invitations. */
export const TEAM_SAMPLES: CliSamples = {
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
};
