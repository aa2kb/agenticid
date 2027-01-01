import { beforeEach, describe, expect, it, vi } from "vitest";

import { clerk } from "@/lib/clerk";
import { LOST_ATTEMPT, NO_ACCOUNT, sendCode, verifyCode } from "@/lib/clerk-sign-in";

vi.mock("@/lib/clerk", () => ({
  clerk: vi.fn(),
  clerkErrorCode: (error: { code?: string }) => error.code,
  clerkErrorMessage: (error: { message?: string }) => error.message ?? "",
}));

/** An instance that does not know the email, and answers a sign-up with `signUpError`. */
function unknownEmail(signUpError: { code: string }): void {
  const create = vi.fn().mockRejectedValue({ code: "form_identifier_not_found" });
  vi.mocked(clerk).mockResolvedValue({
    client: { signIn: { create }, signUp: { create: vi.fn().mockRejectedValue(signUpError) } },
  } as never);
}

describe("sendCode for an unknown email", () => {
  beforeEach(() => vi.mocked(clerk).mockReset());

  it("says there is no account when sign-up is restricted", async () => {
    unknownEmail({ code: "sign_up_mode_restricted" });
    await expect(sendCode("nobody@example.com")).rejects.toThrow(NO_ACCOUNT);
  });

  it("passes any other refusal through", async () => {
    unknownEmail({ code: "too_many_requests" });
    await expect(sendCode("nobody@example.com")).rejects.toEqual({ code: "too_many_requests" });
  });
});

describe("verifyCode", () => {
  const attempt = (error: { code: string; message: string }) =>
    vi.mocked(clerk).mockResolvedValue({
      client: { signIn: { attemptFirstFactor: vi.fn().mockRejectedValue(error) }, signUp: {} },
    } as never);

  it("says what to do when Clerk lost the sign-in attempt", async () => {
    attempt({
      code: "resource_not_found",
      message: "No sign in attempt was found. Please try again.",
    });
    await expect(verifyCode("sign-in", "123456")).rejects.toThrow(LOST_ATTEMPT);
  });

  it("passes any other refusal through", async () => {
    const incorrect = { code: "form_code_incorrect", message: "Incorrect code" };
    attempt(incorrect);
    await expect(verifyCode("sign-in", "000000")).rejects.toBe(incorrect);
  });
});
