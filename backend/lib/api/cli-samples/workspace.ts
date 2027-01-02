import type { CliSamples } from "./cli-samples-type";

/** CLI samples of the workspace's address and branding. */
export const WORKSPACE_SAMPLES: CliSamples = {
  "GET /v1/workspace/address": ["agenticid workspace address"],
  "GET /v1/workspace/availability": ["agenticid workspace check acme-labs"],
  "PATCH /v1/workspace/address": ["agenticid workspace rename acme-labs --from acme-studio --yes"],
  "GET /v1/workspace/branding": ["agenticid workspace branding"],
  "PATCH /v1/workspace/branding": [
    'agenticid workspace brand --header on --accent "#2563eb" --background "#18181b" --text "#ffffff" --logo mark.svg',
    "agenticid workspace brand --reset-logo",
  ],
  "GET /v1/workspace/logo/{token}": ["agenticid workspace logo <token> --out logo.svg"],
};
