import type { CliSamples } from "./cli-samples-type";

/** CLI samples of an agent's own mail. */
export const MAIL_SAMPLES: CliSamples = {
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
