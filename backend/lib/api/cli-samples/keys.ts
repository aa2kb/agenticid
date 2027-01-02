import type { CliSamples } from "./cli-samples-type";

/** CLI samples of agent keys. */
export const KEY_SAMPLES: CliSamples = {
  "GET /v1/keys": ["agenticid keys list"],
  "GET /v1/agents/{id}/keys": ["agenticid keys list --agent billing-bot"],
  "POST /v1/agents/{id}/keys": [
    "agenticid keys create --agent billing-bot --name Billing",
    "agenticid keys rotate --yes",
    "agenticid keys rotate --agent billing-bot --yes",
  ],
  "DELETE /v1/keys/{id}": ["agenticid keys revoke key_abc123 --yes"],
};
