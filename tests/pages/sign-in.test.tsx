import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PRODUCT_NAME } from "@/lib/brand";
import { NO_ACCOUNT } from "@/lib/clerk-sign-in";
import { loadPage } from "@/lib/navigate";
import SignInPage from "../../pages/sign-in";
import { authCalls, resetAuth, setAuth, signedInUser } from "../support/auth-mock";

vi.mock("@/lib/auth-client", async () => (await import("../support/auth-mock")).authClientMock());
vi.mock("@/lib/navigate", () => ({ loadPage: vi.fn() }));

/** The sign-in page with the props its loader (pages/sign-in.server.ts) would pass. */
function renderAt(email = "", redirectTo = "/app") {
  render(<SignInPage email={email} redirectTo={redirectTo} />);
}

const leftFor = (path: string) => waitFor(() => expect(loadPage).toHaveBeenCalledWith(path, { replace: true }));

describe("SignInPage", () => {
  beforeEach(() => {
    resetAuth();
    vi.mocked(loadPage).mockClear();
  });

  it("shows two lines of copy and the email step", () => {
    renderAt();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(`Welcome to ${PRODUCT_NAME}`);
    expect(screen.getByText("Sign in with your email.")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveValue("");
  });

  it("pre-fills the email passed from the landing page", () => {
    renderAt("me@example.com");
    expect(screen.getByLabelText("Email")).toHaveValue("me@example.com");
  });

  it("signs a new user up: email, code, then name, then the redirect target", async () => {
    renderAt("", "/app/settings");
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: " New@Example.com " } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText("Check your email")).toBeInTheDocument();
    expect(authCalls.sendCode).toHaveBeenCalledWith("new@example.com");

    fireEvent.change(screen.getByLabelText("Sign-in code"), { target: { value: "123456" } });
    expect(await screen.findByText("What's your name?")).toBeInTheDocument();
    expect(authCalls.verifyCode).toHaveBeenCalledWith("sign-up", "123456");

    fireEvent.change(screen.getByLabelText("First name"), { target: { value: "New" } });
    fireEvent.change(screen.getByLabelText("Last name"), { target: { value: "Person" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    await leftFor("/app/settings");
    expect(authCalls.saveName).toHaveBeenCalledWith("New", "Person");
  });

  it("signs a returning user in with just the code", async () => {
    renderAt("", "/app/settings");
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "jane@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.change(await screen.findByLabelText("Sign-in code"), { target: { value: "654321" } });
    await leftFor("/app/settings");
    expect(authCalls.verifyCode).toHaveBeenCalledWith("sign-in", "654321");
    expect(authCalls.saveName).not.toHaveBeenCalled();
  });

  it("starts each step with its own empty field, not the one before", async () => {
    renderAt("someone@example.com");
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByLabelText("Sign-in code")).toHaveValue("");
  });

  it("shows Clerk's error message", async () => {
    authCalls.sendCode.mockRejectedValueOnce(new Error("Too many requests"));
    renderAt();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "x@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Too many requests");
    expect(screen.queryByText("Check your email")).not.toBeInTheDocument();
  });

  it("offers the waiting list to an email without an account", async () => {
    authCalls.sendCode.mockRejectedValueOnce(new Error(NO_ACCOUNT));
    renderAt();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "new@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Request access to join the waiting list");
    expect(screen.getByRole("link", { name: "Request access" })).toHaveAttribute("href", "/request-access?email=new%40example.com");
  });

  it("keeps the keyboard on the code after a wrong one", async () => {
    authCalls.verifyCode.mockRejectedValueOnce(new Error("Incorrect code"));
    renderAt("a@example.com");
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    const code = await screen.findByLabelText("Sign-in code");
    await waitFor(() => expect(code).toHaveFocus());
    fireEvent.change(code, { target: { value: "000000" } });
    expect(screen.getByRole("button", { name: "Checking code…" })).toBeInTheDocument();
    expect(await screen.findByRole("alert")).toHaveTextContent("Incorrect code");
    await waitFor(() => expect(code).toHaveFocus());
    expect(code).toHaveValue("000000");
  });

  it("lets the user go back and use a different email", async () => {
    renderAt("a@example.com");
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.click(await screen.findByRole("button", { name: "Use a different email" }));
    expect(await screen.findByLabelText("Email")).toHaveValue("a@example.com");
  });

  it("shows the email form at once while the session loads", () => {
    setAuth({ pending: true });
    renderAt();
    expect(screen.getByLabelText("Email")).toBeInTheDocument();
  });

  it("cannot be used before sign-in has loaded", () => {
    setAuth({ status: "loading" });
    renderAt();
    expect(screen.getByLabelText("Email")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();
  });

  it("says sign-in is unavailable and offers the sample instead of asking for an email", () => {
    setAuth({ status: "unavailable" });
    renderAt();
    expect(screen.getByText("Sign-in is unavailable")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Explore the sample" })).toHaveAttribute("href", "/demo");
    expect(screen.queryByLabelText("Email")).not.toBeInTheDocument();
  });

  it("sends users who already have a session and name straight to the app", async () => {
    setAuth({ user: signedInUser });
    renderAt();
    await leftFor("/app");
  });
});
