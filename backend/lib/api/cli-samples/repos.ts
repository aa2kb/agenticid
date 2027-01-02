import type { CliSamples } from "./cli-samples-type";

/** CLI samples of Git repositories. */
export const REPO_SAMPLES: CliSamples = {
  "GET /v1/repos/{id}/content": [
    "agenticid repos download rp_abc123 --path README.md --ref main --out README.md",
  ],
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
};
