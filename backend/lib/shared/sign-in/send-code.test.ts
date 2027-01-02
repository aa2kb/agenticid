import { beforeEach, expect, it, vi } from "vitest";

import { clerkErrorCode } from "./clerk-error-code";
import { loadClerk } from "./load-clerk";
import { NO_ACCOUNT } from "./messages";
import { sendCode } from "./send-code";

vi.mock("./load-clerk", () => ({ loadClerk: vi.fn() }));
vi.mock("./clerk-error-code", () => ({
  clerkErrorCode: vi.fn((error: { code?: string }) => error.code),
}));

const clerkError = (code: string): Error => Object.assign(new Error(code), { code });
const unknownEmail = clerkError("form_identifier_not_found");
const prepareFirstFactor = vi.fn();
const prepareEmailAddressVerification = vi.fn();

function serve(signIn: () => Promise<unknown>, signUp: () => Promise<unknown>): void {
  vi.mocked(loadClerk).mockResolvedValue({
    client: { signIn: { create: signIn }, signUp: { create: signUp } },
  } as never);
}

beforeEach(() => {
  vi.mocked(loadClerk).mockReset();
  prepareFirstFactor.mockReset();
  prepareEmailAddressVerification.mockReset();
});

it("emails a code to an address that has an account", async () => {
  const factors = [{ strategy: "password" }, { strategy: "email_code", emailAddressId: "em_1" }];
  const signUp = vi.fn();
  serve(async () => ({ supportedFirstFactors: factors, prepareFirstFactor }), signUp);
  await expect(sendCode("jane@example.com")).resolves.toBe("sign-in");
  expect(prepareFirstFactor).toHaveBeenCalledWith({
    strategy: "email_code",
    emailAddressId: "em_1",
  });
  expect(signUp).not.toHaveBeenCalled();
});

it("refuses an account that cannot sign in with a code", async () => {
  serve(async () => ({ supportedFirstFactors: [{ strategy: "password" }] }), vi.fn());
  await expect(sendCode("jane@example.com")).rejects.toThrow(
    "Email codes are not available for this account.",
  );
});

it("signs up an unknown email", async () => {
  const create = vi.fn(async () => ({ prepareEmailAddressVerification }));
  serve(() => Promise.reject(unknownEmail), create);
  await expect(sendCode("new@example.com")).resolves.toBe("sign-up");
  expect(create).toHaveBeenCalledWith({ emailAddress: "new@example.com" });
  expect(prepareEmailAddressVerification).toHaveBeenCalledWith({ strategy: "email_code" });
});

it("says there is no account when sign-up is restricted", async () => {
  const restricted = clerkError("sign_up_mode_restricted");
  serve(
    () => Promise.reject(unknownEmail),
    () => Promise.reject(restricted),
  );
  await expect(sendCode("nobody@example.com")).rejects.toThrow(NO_ACCOUNT);
});

it("passes any other refusal through", async () => {
  const refusal = clerkError("too_many_requests");
  serve(
    () => Promise.reject(unknownEmail),
    () => Promise.reject(refusal),
  );
  await expect(sendCode("nobody@example.com")).rejects.toBe(refusal);
  serve(() => Promise.reject(refusal), vi.fn());
  await expect(sendCode("nobody@example.com")).rejects.toBe(refusal);
  expect(clerkErrorCode).toHaveBeenCalledWith(refusal);
});
