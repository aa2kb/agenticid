import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fetch, FetchError } from "void/client";
import { AgentsScreen } from "@/components/console/agents-screen";
import type { AgentCreation, AgentEntry, Console } from "@/lib/console/types";

const router = { refresh: vi.fn(async () => {}), visit: vi.fn() };

vi.mock("@void/react", async (original) => ({
  ...(await original<typeof import("@void/react")>()),
  useRouter: () => router,
  useShared: () => ({ user: null }),
  Link: ({ children, href, ...props }: React.ComponentProps<"a">) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));
vi.mock("@clerk/react", () => ({ useUser: () => ({ user: null }), useClerk: () => ({}) }));
vi.mock("void/client", () => ({
  fetch: vi.fn(),
  FetchError: class extends Error {
    constructor(public data?: unknown) {
      super("failed");
    }
  },
}));

const api = vi.mocked(fetch as unknown as (path: string, options?: unknown) => Promise<unknown>);
const apiFailure = (code: string, message: string) => new (FetchError as unknown as new (data: unknown) => Error)({ error: { code, message } });

const live: Console = { mode: "live", basePath: "/app", workspaceName: "Acme", account: { name: "Ada", email: "ada@example.com" }, agents: [] };
const creation: AgentCreation = { allowed: true, suffix: ".acme@agenticid.cloud" };
const entry = (i: number): AgentEntry => ({ slug: `a${i}`, name: `Agent ${i}`, address: `a${i}.acme@agenticid.cloud`, title: "", team: "", manager: null, status: "active", messageCount: 0 });

const show = (props: { agents?: AgentEntry[]; creation?: AgentCreation | null } = { creation }) =>
  render(<AgentsScreen console={live} agents={props.agents ?? []} creation={props.creation} />);

const open = () => fireEvent.click(screen.getByRole("button", { name: "New agent" }));
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const submit = () => fireEvent.click(screen.getByRole("button", { name: "Add agent" }));

beforeEach(() => {
  api.mockReset();
  router.refresh.mockClear();
});

describe("New agent", () => {
  it("fills the address from the name until it is edited", () => {
    show();
    open();
    type("First name", "Zoë");
    type("Last name", "Billing Bot");
    expect(screen.getByLabelText("Address name")).toHaveValue("zoe-billing-bot");
    expect(screen.getByText(".acme@agenticid.cloud")).toBeInTheDocument();
    type("Address name", "Bills");
    type("First name", "Ada");
    expect(screen.getByLabelText("Address name")).toHaveValue("bills");
  });

  it("points at the first invalid field without calling the server", () => {
    show();
    open();
    submit();
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a first name");
    expect(screen.getByLabelText("First name")).toHaveFocus();
    type("First name", "Postmaster");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    submit();
    expect(screen.getByRole("alert")).toHaveTextContent("That address is reserved");
    expect(screen.getByLabelText("Address name")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Address name")).toHaveFocus();
    expect(api).not.toHaveBeenCalled();
  });

  it.each(["Support", "Billing"])("accepts %s as a name", (name) => {
    api.mockReturnValueOnce(new Promise(() => {}));
    show();
    open();
    type("First name", name);
    submit();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(api).toHaveBeenCalledWith("/api/agents", { method: "POST", body: { firstName: name, lastName: "", slug: name.toLowerCase(), teamIds: [], avatar: expect.any(Object), canCreateTeams: true } });
  });

  it("shows a taken address on its field and keeps what was typed", async () => {
    api.mockRejectedValueOnce(apiFailure("slug_taken", "That address is taken"));
    show();
    open();
    type("First name", "Invoices");
    submit();
    expect(await screen.findByText("That address is taken")).toBeInTheDocument();
    expect(screen.getByLabelText("Address name")).toHaveFocus();
    expect(screen.getByLabelText("First name")).toHaveValue("Invoices");
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("shows other refusals in the form", async () => {
    api.mockRejectedValueOnce(apiFailure("agent_limit", "A team can have at most 50 agents"));
    show();
    open();
    type("First name", "Invoices");
    submit();
    expect(await screen.findByRole("alert")).toHaveTextContent("A team can have at most 50 agents");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("sends the form, reads the list again, closes and says so", async () => {
    api.mockResolvedValueOnce({ agent: { slug: "billing-bot", name: "Billing Bot", address: "billing-bot.acme@agenticid.cloud" } });
    show();
    open();
    type("First name", "Invoices");
    type("Last name", "Bot");
    submit();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(api).toHaveBeenCalledWith("/api/agents", { method: "POST", body: { firstName: "Invoices", lastName: "Bot", slug: "invoices-bot", teamIds: [], avatar: expect.any(Object), canCreateTeams: true } });
    expect(router.refresh).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("Billing Bot added")).toBeInTheDocument();
  });

  it("is off for members, with the reason", () => {
    show({ creation: { ...creation, allowed: false } });
    expect(screen.getByRole("button", { name: "New agent" })).toBeDisabled();
    expect(screen.getByText("Only team admins can add agents.")).toBeInTheDocument();
  });

  it("is not offered where nothing can be added", () => {
    show({ creation: null });
    expect(screen.queryByRole("button", { name: "New agent" })).not.toBeInTheDocument();
  });
});

describe("a long list of agents", () => {
  it("shows more than ten, and pages beyond fifty", () => {
    show({ agents: Array.from({ length: 51 }, (_, i) => entry(i)) });
    expect(screen.getByRole("link", { name: "Agent 10" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Agent 50" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /next page/i })).toBeInTheDocument();
  });
});
