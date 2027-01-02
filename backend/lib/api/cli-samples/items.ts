import type { CliSamples } from "./cli-samples-type";

/** CLI samples of search, item links and comments. */
export const ITEM_SAMPLES: CliSamples = {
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
};
