import { expect, it, vi } from "vitest";

import { loadClerk } from "./load-clerk";
import { LOST_ATTEMPT } from "./messages";
import { verifyCode } from "./verify-code";

vi.mock("./load-clerk", () => ({ loadClerk: vi.fn() }));
vi.mock("./clerk-error-message", () => ({
  clerkErrorMessage: (error: { message?: string }) => error.message ?? "",
}));

type Answer = { status?: string; createdSessionId?: string | null };

const setActive = vi.fn(async () => {});

/** Clerk answers the code of a sign-in and of a sign-up this way. */
function serve(signIn: () => Promise<Answer>, signUp: () => Promise<Answer>): void {
  const client = {
    signIn: { attemptFirstFactor: signIn },
    signUp: { attemptEmailAddressVerification: signUp },
  };
  vi.mocked(loadClerk).mockResolvedValue({ client, setActive } as never);
}

const serveBoth = (answer: () => Promise<Answer>): void => serve(answer, answer);

it("signs in with the session of a right code", async () => {
  serveBoth(async () => ({ status: "complete", createdSessionId: "se_1" }));
  await expect(verifyCode("sign-in", "123456")).resolves.toBe("signed-in");
  await expect(verifyCode("sign-up", "123456")).resolves.toBe("signed-in");
  expect(setActive).toHaveBeenCalledWith({ session: "se_1" });
});

it("asks a new account for its name", async () => {
  serveBoth(async () => ({ status: "missing_requirements" }));
  await expect(verifyCode("sign-up", "123456")).resolves.toBe("needs-name");
});

it("says what to do when Clerk lost the sign-in attempt", async () => {
  const error = new Error("No sign in attempt was found. Please try again.");
  serveBoth(() => Promise.reject(error));
  await expect(verifyCode("sign-in", "123456")).rejects.toThrow(LOST_ATTEMPT);
});

it("passes any other refusal through", async () => {
  const incorrect = new Error("Incorrect code");
  serveBoth(() => Promise.reject(incorrect));
  await expect(verifyCode("sign-in", "000000")).rejects.toBe(incorrect);
});

it("refuses an accepted code that opened no session", async () => {
  serveBoth(async () => ({ status: "complete", createdSessionId: null }));
  await expect(verifyCode("sign-in", "123456")).rejects.toThrow("Sign-in did not finish");
});

it("keeps the error of a session that could not be opened", async () => {
  const error = new Error("No sign in attempt was found.");
  serveBoth(async () => ({ createdSessionId: "se_1" }));
  setActive.mockRejectedValueOnce(error);
  await expect(verifyCode("sign-in", "123456")).rejects.toBe(error);
});
