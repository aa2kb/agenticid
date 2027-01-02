import type { CliSamples } from "./cli-samples-type";

/** CLI samples of agents, their profiles and avatars. */
export const AGENT_SAMPLES: CliSamples = {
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
};
