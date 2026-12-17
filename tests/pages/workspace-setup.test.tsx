import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fetch, FetchError } from "void/client";
import { WorkspaceSetup } from "@/components/console/workspace-setup";
import { loadPage } from "@/lib/navigate";
import { authCalls, resetAuth } from "../support/auth-mock";

vi.mock("@/lib/auth-client", async () => (await import("../support/auth-mock")).authClientMock());
vi.mock("@/lib/navigate", () => ({ loadPage: vi.fn() }));
vi.mock("void/client", () => ({
  fetch: vi.fn(),
  FetchError: class extends Error {
    constructor(public data?: unknown) {
      super("failed");
    }
  },
}));

const api = vi.mocked(fetch as unknown as (path: string, options?: { method?: string }) => Promise<unknown>);
const posts = () => api.mock.calls.filter(([, options]) => options?.method === "POST").length;
const apiFailure = (code: string, message: string) => new (FetchError as unknown as new (data: unknown) => Error)({ error: { code, message } });
const created = { workspace: { orgId: "org_new", name: "Acme Labs" } };

function showCreate() {
  render(<WorkspaceSetup setup={{ open: [], canCreate: true }} />);
}

const submit = () => fireEvent.click(screen.getByRole("button", { name: "Create team" }));
const typeName = (value: string) => fireEvent.change(screen.getByLabelText("Name"), { target: { value } });

beforeEach(() => {
  resetAuth();
  api.mockReset();
  vi.mocked(loadPage).mockClear();
});

describe("creating a workspace", () => {
  it("points at the first invalid field without calling the server", async () => {
    showCreate();
    submit();
    expect(screen.getByRole("alert")).toHaveTextContent("Name needs at least 2 characters");
    await waitFor(() => expect(screen.getByLabelText("Name")).toHaveFocus());
    typeName("Admin");
    submit();
    expect(screen.getByRole("alert")).toHaveTextContent("That address is reserved");
    expect(screen.getByLabelText("Address")).toHaveAttribute("aria-invalid", "true");
    await waitFor(() => expect(screen.getByLabelText("Address")).toHaveFocus());
    expect(api).not.toHaveBeenCalled();
  });

  it("attaches a taken address to its field and keeps what was typed", async () => {
    api.mockRejectedValueOnce(apiFailure("slug_taken", "That address is taken"));
    showCreate();
    typeName("Acme Labs");
    submit();
    expect(await screen.findByText("That address is taken")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText("Address")).toHaveFocus());
    expect(screen.getByLabelText("Name")).toHaveValue("Acme Labs");
  });

  it("submits once, shows that it is working, then opens the new workspace", async () => {
    api.mockResolvedValueOnce(created);
    showCreate();
    typeName("Acme Labs");
    submit();
    const button = screen.getByRole("button", { name: "Creating team…" });
    fireEvent.click(button);
    await waitFor(() => expect(loadPage).toHaveBeenCalledWith("/app"));
    expect(authCalls.openOrganization).toHaveBeenCalledWith("org_new");
    expect(posts()).toBe(1);
  });

  it("offers to open, never to create again, when the new workspace does not open", async () => {
    api.mockResolvedValueOnce(created).mockRejectedValueOnce(new Error("offline"));
    authCalls.openOrganization.mockRejectedValueOnce(new Error("Clerk is down"));
    showCreate();
    typeName("Acme Labs");
    submit();
    expect(await screen.findByRole("alert")).toHaveTextContent("Your team was created, but it did not open");
    expect(screen.queryByRole("button", { name: "Create team" })).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "Open Acme Labs" })).toHaveFocus());
    fireEvent.click(screen.getByRole("button", { name: "Open Acme Labs" }));
    await waitFor(() => expect(loadPage).toHaveBeenCalledWith("/app"));
    expect(posts()).toBe(1);
  });

  it("looks for the workspace before another attempt when the answer is unclear", async () => {
    api.mockRejectedValueOnce(new Error("timeout")).mockResolvedValueOnce({ setup: { open: [{ orgId: "org_new", name: "Acme Labs" }], canCreate: false } });
    showCreate();
    typeName("Acme Labs");
    submit();
    expect(await screen.findByRole("button", { name: "Open Acme Labs" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Create team" })).not.toBeInTheDocument();
  });

  it("waits for a successful check before offering the form again, with the typed values", async () => {
    api.mockRejectedValueOnce(new Error("timeout")).mockRejectedValueOnce(new Error("offline"));
    showCreate();
    typeName("Acme Labs");
    submit();
    expect(await screen.findByText("Could not check your teams")).toBeInTheDocument();
    api.mockResolvedValueOnce({ setup: { open: [], canCreate: true } });
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByLabelText("Name")).toHaveValue("Acme Labs");
  });

  it("returns to the available choices when creating is denied", async () => {
    api.mockRejectedValueOnce(apiFailure("not_allowed", "Creating a team is not open to this account yet")).mockResolvedValueOnce({ setup: { open: [], canCreate: false } });
    showCreate();
    typeName("Acme Labs");
    submit();
    expect(await screen.findByText("No team yet")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("not open to this account");
    expect(screen.getByRole("link", { name: "Explore the sample" })).toHaveAttribute("href", "/demo");
  });
});

describe("opening a workspace", () => {
  it("keeps the list and allows a retry when it does not open", async () => {
    authCalls.openOrganization.mockRejectedValueOnce(new Error("Clerk is down"));
    render(<WorkspaceSetup setup={{ open: [{ orgId: "org_a", name: "A Co" }, { orgId: "org_b", name: "B Co" }], canCreate: false }} />);
    fireEvent.click(screen.getByRole("button", { name: "Open A Co" }));
    expect(screen.getByRole("button", { name: "Opening A Co" })).toHaveAttribute("aria-disabled", "true");
    expect(await screen.findByRole("alert")).toHaveTextContent("did not open");
    fireEvent.click(screen.getByRole("button", { name: "Open A Co" }));
    await waitFor(() => expect(loadPage).toHaveBeenCalledWith("/app"));
    expect(screen.getByRole("button", { name: "Open B Co" })).toBeInTheDocument();
  });

  it("shows long names in full, with an action named for each", () => {
    const names = ["North Region Customer Operations and Billing", "North Region Customer Operations and Support"];
    render(<WorkspaceSetup setup={{ open: names.map((name, i) => ({ orgId: `org_${i}`, name })), canCreate: false }} />);
    for (const name of names) {
      expect(screen.getByText(name)).not.toHaveClass("truncate");
      expect(screen.getByRole("button", { name: `Open ${name}` })).toHaveTextContent("Open");
    }
  });
});
