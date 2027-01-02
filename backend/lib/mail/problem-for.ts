import type { SendEmailError } from "void/email";
import { logger } from "void/log";

import { ApiProblemError } from "../api/problem";

const recipientRefused = (): ApiProblemError =>
  new ApiProblemError(422, "recipient_rejected", "A recipient address was refused");

const REFUSALS: Partial<Record<SendEmailError["code"], () => ApiProblemError>> = {
  INVALID_TO: recipientRefused,
  UNVERIFIED_DESTINATION: recipientRefused,
  QUOTA_EXCEEDED: () =>
    new ApiProblemError(
      429,
      "send_limit",
      "The sending limit of the service is reached. Try again later",
    ),
  MIME_ERROR: () =>
    new ApiProblemError(
      400,
      "invalid_request",
      "The message could not be built: check the subject, the text and the files",
    ),
};

/** The sending service's refusal as the API's answer. A failure of the service itself is logged by its code. */
export function problemFor({ code }: Pick<SendEmailError, "code">): ApiProblemError {
  const refusal = REFUSALS[code];
  if (refusal) return refusal();
  logger.error("send failed", { code });
  return new ApiProblemError(
    503,
    "sending_unavailable",
    code === "OUTCOME_UNKNOWN"
      ? "The message may or may not have been sent. Check your sent mail before sending again"
      : "Sending is not available right now",
  );
}
