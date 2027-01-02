import { expect, it as base, vi } from "vitest";

import { problemFor } from "./problem-for";

const it = base.extend("log", { auto: true }, () =>
  vi
    .spyOn(console, "error")
    .mockReset()
    .mockImplementation(() => {}),
);

it("answers the refusals it knows, and logs nothing", ({ log }) => {
  for (const [code, status, answer] of [
    ["INVALID_TO", 422, "recipient_rejected"],
    ["UNVERIFIED_DESTINATION", 422, "recipient_rejected"],
    ["QUOTA_EXCEEDED", 429, "send_limit"],
    ["MIME_ERROR", 400, "invalid_request"],
  ] as const) {
    expect(problemFor({ code })).toMatchObject({ status, code: answer });
  }
  expect(log).not.toHaveBeenCalled();
});

it("says so when the mail may have gone out, and logs the code", ({ log }) => {
  expect(problemFor({ code: "OUTCOME_UNKNOWN" })).toMatchObject({
    status: 503,
    code: "sending_unavailable",
    message: "The message may or may not have been sent. Check your sent mail before sending again",
  });
  expect(log).toHaveBeenCalledWith(expect.stringContaining("OUTCOME_UNKNOWN"));
});

it("answers any other failure of the service as unavailable", () => {
  expect(problemFor({ code: "UPSTREAM_ERROR" })).toMatchObject({
    status: 503,
    message: "Sending is not available right now",
  });
});
