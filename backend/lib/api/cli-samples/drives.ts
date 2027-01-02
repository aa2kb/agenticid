import type { CliSamples } from "./cli-samples-type";

/** CLI samples of drives, their files and access. */
export const DRIVE_SAMPLES: CliSamples = {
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
};
