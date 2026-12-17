/** The key panel of an agent (issue #49): a key is shown reliably, and a failure is said out loud. */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { fetch, FetchError } from "void/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AgentKeys } from "@/components/console/agent-keys";
import type { AgentKey } from "@/lib/console/types";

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

const api = vi.mocked(fetch as unknown as (path: string, options?: { method: string }) => Promise<unknown>);
const key: AgentKey = { id: "key_1", prefix: "aid_ab12", scopes: ["mail:self"], createdAt: "2026-12-09T10:00:00Z", lastUsedAt: null, revokedAt: null };

describe("AgentKeys", () => {
  beforeEach(() => api.mockReset());

  it("shows the new key once and the list the server holds", async () => {
    api.mockResolvedValueOnce({ key: "aid_secret_value", apiKey: key }).mockResolvedValueOnce({ apiKeys: [key] });
    render(<AgentKeys slug="ada" initial={[]} />);
    expect(screen.getByText("No keys yet.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Create key" }));
    await waitFor(() => expect(screen.getByText("aid_secret_value")).toBeInTheDocument());
    await waitFor(() => expect(screen.getByText("aid_ab12…")).toBeInTheDocument());
    expect(screen.queryByText("No keys yet.")).toBeNull();
    expect(api).toHaveBeenCalledTimes(2);
  });

  it("says what went wrong instead of staying silent", async () => {
    const refusal = new (FetchError as never as new (data: unknown) => Error)({ error: { code: "key_limit", message: "An agent can hold 5 active keys. Revoke one first" } });
    api.mockRejectedValueOnce(refusal);
    render(<AgentKeys slug="ada" initial={[]} />);
    fireEvent.click(screen.getByRole("button", { name: "Create key" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("An agent can hold 5 active keys. Revoke one first"));
    expect(screen.getByText("No keys yet.")).toBeInTheDocument();
  });

  it("creates one key for a double click", async () => {
    api.mockResolvedValueOnce({ key: "aid_secret_value", apiKey: key }).mockResolvedValueOnce({ apiKeys: [key] });
    render(<AgentKeys slug="ada" initial={[]} />);
    const button = screen.getByRole("button", { name: "Create key" });
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => expect(screen.getByText("aid_secret_value")).toBeInTheDocument());
    expect(api.mock.calls.filter(([, o]) => o?.method === "POST")).toHaveLength(1);
  });
});
