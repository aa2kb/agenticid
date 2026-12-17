import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fetch, FetchError } from "void/client";
import { WorkspaceSwitcher } from "@/components/console/workspace-switcher";
import { SidebarProvider } from "@/components/ui/sidebar";
import type { WorkspaceSetup } from "@/lib/console/types";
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

const api = vi.mocked(fetch as unknown as (path: string, options?: { method?: string; body?: unknown }) => Promise<unknown>);
const apiFailure = (code: string, message: string) => new (FetchError as unknown as new (data: unknown) => Error)({ error: { code, message } });
const two = [
  { orgId: "org_a", name: "Alpha" },
  { orgId: "org_b", name: "Beta" },
];
const answer = (setup: WorkspaceSetup) => api.mockResolvedValueOnce({ setup });

const trigger = () => screen.getByRole("button", { name: /Alpha/ });
function openMenu() {
  render(
    <SidebarProvider>
      <WorkspaceSwitcher orgId="org_a" name="Alpha" />
    </SidebarProvider>,
  );
  fireEvent.click(trigger());
}
const newWorkspace = () => screen.getByRole("menuitem", { name: /New team/ });

beforeEach(() => {
  resetAuth();
  api.mockReset();
  vi.mocked(loadPage).mockClear();
});

describe("workspace switcher", () => {
  it("lists the person's workspaces with a check on the open one, and opens another", async () => {
    answer({ open: two, canCreate: true });
    openMenu();
    const beta = await screen.findByRole("menuitemradio", { name: "Beta" });
    expect(screen.getByRole("menuitemradio", { name: "Alpha" })).toHaveAttribute("aria-checked", "true");
    expect(beta).toHaveAttribute("aria-checked", "false");
    expect(api).toHaveBeenCalledWith("/api/workspaces");
    fireEvent.click(beta);
    await waitFor(() => expect(loadPage).toHaveBeenCalledWith("/app"));
    expect(authCalls.openOrganization).toHaveBeenCalledWith("org_b");
  });

  it("says so when the chosen workspace does not open", async () => {
    answer({ open: two, canCreate: true });
    authCalls.openOrganization.mockRejectedValueOnce(new Error("not a member"));
    openMenu();
    fireEvent.click(await screen.findByRole("menuitemradio", { name: "Beta" }));
    expect(await screen.findByText("The team did not open. Try again.")).toBeInTheDocument();
    expect(loadPage).not.toHaveBeenCalled();
  });

  it.each([
    [{ open: two, canCreate: false }, "Creating teams isn't open to your account yet."],
    [{ open: two, canCreate: false, atLimit: true }, "You've created 3 teams, the most allowed"],
  ])("disables New workspace and says why (%#)", async (setup, reason) => {
    answer(setup);
    openMenu();
    expect(await screen.findByText(reason)).toBeInTheDocument();
    expect(newWorkspace()).toHaveAttribute("aria-disabled", "true");
  });

  it("keeps the open workspace and offers Try again when the list cannot be read", async () => {
    api.mockRejectedValueOnce(new Error("offline"));
    openMenu();
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not check your teams");
    expect(screen.getByRole("menuitemradio", { name: "Alpha" })).toBeInTheDocument();
    answer({ open: two, canCreate: true });
    fireEvent.click(screen.getByRole("menuitem", { name: "Try again" }));
    expect(await screen.findByRole("menuitemradio", { name: "Beta" })).toBeInTheDocument();
  });

  it("creates a workspace in a dialog, then opens it", async () => {
    answer({ open: two, canCreate: true });
    openMenu();
    await screen.findByRole("menuitemradio", { name: "Beta" });
    fireEvent.click(newWorkspace());
    const dialog = await screen.findByRole("dialog", { name: "New team" });
    fireEvent.change(within(dialog).getByLabelText("Name"), { target: { value: "Acme Labs" } });
    expect(dialog).toHaveTextContent("<agent>.acme-labs@agenticid.cloud");
    api.mockResolvedValueOnce({ workspace: { orgId: "org_new", name: "Acme Labs" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Create team" }));
    await waitFor(() => expect(loadPage).toHaveBeenCalledWith("/app"));
    expect(api).toHaveBeenLastCalledWith("/api/workspaces", { method: "POST", body: { name: "Acme Labs", slug: "acme-labs" } });
    expect(authCalls.openOrganization).toHaveBeenCalledWith("org_new");
  });

  it("offers only to open a workspace that was created but did not open", async () => {
    answer({ open: two, canCreate: true });
    openMenu();
    await screen.findByRole("menuitemradio", { name: "Beta" });
    fireEvent.click(newWorkspace());
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Name"), { target: { value: "Acme Labs" } });
    api.mockResolvedValueOnce({ workspace: { orgId: "org_new", name: "Acme Labs" } });
    answer({ open: two, canCreate: true });
    authCalls.openOrganization.mockRejectedValueOnce(new Error("slow"));
    fireEvent.click(within(dialog).getByRole("button", { name: "Create team" }));
    expect(await within(dialog).findByRole("button", { name: "Open Acme Labs" })).toBeInTheDocument();
    expect(within(dialog).queryByLabelText("Name")).not.toBeInTheDocument();
  });

  it("shows the server's reason when creating is refused", async () => {
    answer({ open: two, canCreate: true });
    openMenu();
    await screen.findByRole("menuitemradio", { name: "Beta" });
    fireEvent.click(newWorkspace());
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Name"), { target: { value: "Acme Labs" } });
    api.mockRejectedValueOnce(apiFailure("workspace_limit", "You've created 3 teams, the most allowed"));
    answer({ open: two, canCreate: false, atLimit: true });
    fireEvent.click(within(dialog).getByRole("button", { name: "Create team" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("You've created 3 teams");
  });
});
