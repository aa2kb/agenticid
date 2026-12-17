import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { fetch, FetchError } from "void/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import NotFound from "../../pages/_not-found";
import RequestAccessPage from "../../pages/request-access";
import { resetAuth, setAuth, signedInUser } from "../support/auth-mock";

vi.mock("@/lib/auth-client", async () => (await import("../support/auth-mock")).authClientMock());

vi.mock("void/client", async () => {
  class FetchError extends Error {
    data: unknown;
    constructor(data: unknown) {
      super("failed");
      this.data = data;
    }
  }
  return { fetch: vi.fn(), FetchError };
});

const api = vi.mocked(fetch as unknown as (path: string, options?: { method: string; body: unknown }) => Promise<unknown>);

describe("RequestAccessPage", () => {
  beforeEach(() => api.mockReset());

  it("explains the waiting list and pre-fills the email", () => {
    render(<RequestAccessPage email="me@example.com" />);
    expect(screen.getByRole("heading", { level: 1, name: "Request access" })).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveValue("me@example.com");
    expect(screen.getByRole("link", { name: /Log in/ })).toHaveAttribute("href", "/sign-in");
  });

  it("sends the form and says who will be written to", async () => {
    api.mockResolvedValue({ ok: true });
    render(<RequestAccessPage email="" />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: " Me@Example.com " } });
    fireEvent.change(screen.getByLabelText("Company (optional)"), { target: { value: "Acme" } });
    fireEvent.click(screen.getByRole("button", { name: "Request access" }));
    expect(await screen.findByText("You are on the list")).toBeInTheDocument();
    expect(api).toHaveBeenCalledWith("/api/access-requests", { method: "POST", body: { email: "me@example.com", name: "", company: "Acme", note: "" } });
    expect(screen.getByText(/me@example\.com/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Explore the sample" })).toHaveAttribute("href", "/demo");
  });

  it("checks the email before sending", () => {
    render(<RequestAccessPage email="" />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "nobody" } });
    fireEvent.click(screen.getByRole("button", { name: "Request access" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a valid email address");
    expect(api).not.toHaveBeenCalled();
  });

  it("shows the server's message when it refuses", async () => {
    const refusal = new (FetchError as never as new (data: unknown) => Error)({ error: { code: "rate_limited", message: "Too many requests right now. Try again later." } });
    api.mockRejectedValueOnce(refusal);
    render(<RequestAccessPage email="a@example.com" />);
    fireEvent.click(screen.getByRole("button", { name: "Request access" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Too many requests right now. Try again later."));
  });
});

describe("NotFound", () => {
  beforeEach(resetAuth);

  it("offers the console, not log in, to a signed-in user", () => {
    setAuth({ user: signedInUser });
    render(<NotFound />);
    expect(screen.getByRole("link", { name: "Open console" }).getAttribute("href")).toBe("/app");
    expect(screen.queryByRole("link", { name: "Log in" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Request access" })).toBeNull();
  });

  it("shows no sign-up or log-in link before it is known who is here", () => {
    setAuth({ pending: true });
    render(<NotFound />);
    expect(screen.queryByRole("link", { name: "Log in" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Open console" })).toBeNull();
    expect(screen.getByRole("link", { name: "Explore the sample" })).toBeInTheDocument();
  });

  it("gives four ways forward", () => {
    render(<NotFound />);
    expect(screen.getByRole("heading", { level: 1, name: "We could not find that page" })).toBeInTheDocument();
    const hrefs = Object.fromEntries(["Explore the sample", "Request access", "Log in", "Back to the home page"].map((name) => [name, screen.getByRole("link", { name }).getAttribute("href")]));
    expect(hrefs).toEqual({
      "Explore the sample": "/demo",
      "Request access": "/request-access",
      "Log in": "/sign-in",
      "Back to the home page": "https://agenticid.cloud",
    });
  });
});
