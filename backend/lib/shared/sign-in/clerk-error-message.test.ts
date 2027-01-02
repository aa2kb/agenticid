import { ClerkAPIResponseError } from "@clerk/react/errors";
import { expect, it } from "vitest";

import { clerkErrorCode } from "./clerk-error-code";
import { clerkErrorMessage } from "./clerk-error-message";

const refusal = (message: string, long_message?: string): ClerkAPIResponseError =>
  new ClerkAPIResponseError("refused", {
    data: [{ code: "form_code_incorrect", message, ...(long_message ? { long_message } : {}) }],
    status: 422,
  });

it("shows Clerk's longer message first, then its short one", () => {
  expect(clerkErrorMessage(refusal("Incorrect", "Incorrect code"))).toBe("Incorrect code");
  expect(clerkErrorMessage(refusal("Incorrect"))).toBe("Incorrect");
});

it("shows the message of any other error, and a general one without it", () => {
  expect(clerkErrorMessage(new Error("offline"))).toBe("offline");
  for (const error of [refusal(""), new Error(" ".trim()), {}]) {
    expect(clerkErrorMessage(error)).toBe("Something went wrong. Try again.");
  }
});

it("reads the code of a Clerk error only", () => {
  expect(clerkErrorCode(refusal("Incorrect"))).toBe("form_code_incorrect");
  expect(clerkErrorCode(new Error("offline"))).toBeUndefined();
});
