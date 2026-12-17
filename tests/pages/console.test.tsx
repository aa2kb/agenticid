import { fireEvent, render, screen, within } from "@testing-library/react";
import { RouterContext, SharedContext } from "@void/react";
import type { ReactNode } from "react";
import { fetch } from "void/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AgentScreen } from "@/components/console/agent-screen";
import { AgentsScreen } from "@/components/console/agents-screen";
import { HomeScreen } from "@/components/console/home-screen";
import { InboxScreen } from "@/components/console/inbox-screen";
import { OrgChartScreen } from "@/components/console/org-chart-screen";
import { SettingsScreen } from "@/components/console/settings-screen";
import { WebhooksScreen } from "@/components/console/webhooks-screen";
import { SITE_URL } from "@/lib/brand";
import type { Console, Delivery, InboxData, InboxMessage } from "@/lib/console/types";
import {
  SAMPLE_AGENTS,
  SAMPLE_CONSOLE,
  SAMPLE_HOME,
  SAMPLE_SETTINGS,
  sampleAgent,
  sampleInbox,
} from "@/lib/demo/data";
import { loadPage } from "@/lib/navigate";
import { authCalls } from "../support/auth-mock";

vi.mock("@/lib/auth-client", async () => (await import("../support/auth-mock")).authClientMock());
vi.mock("void/client", () => ({ fetch: vi.fn() }));
vi.mock("@/lib/navigate", () => ({ loadPage: vi.fn() }));

const router = { visit: vi.fn() };
const show = (ui: ReactNode) =>
  render(
    <SharedContext.Provider value={{ user: null } as never}>
      <RouterContext.Provider value={router as never}>{ui}</RouterContext.Provider>
    </SharedContext.Provider>,
  );
const api = vi.mocked(fetch as unknown as (path: string, options?: { query?: Record<string, string> }) => Promise<unknown>);

const live: Console = { mode: "live", basePath: "/app", workspaceName: "Acme", account: { name: "Ana", email: "ana@example.com" }, agents: [] };

const emptyInbox: InboxData = { agents: [], agentFilter: null, q: "", messages: [], next: null, selected: null, deliveryOn: true };

/** The delivery log UI waits for webhooks (M3): this fixture is test only, the public sample shows none. */
const DELIVERY: Delivery = {
  id: "dlv_invoice",
  messageId: "msg_invoice",
  subject: "Invoice 2041 for November",
  event: "message.received",
  endpoint: "https://hooks.example.com/agenticid",
  attempt: 1,
  httpStatus: 200,
  result: "delivered",
  attemptedAt: Date.UTC(2026, 11, 8, 9, 41),
};

describe("console screens", () => {
  it("centers the narrow screens in the pane and leaves the tables full width", () => {
    const centered = () => document.querySelectorAll('[data-slot="sidebar-inset"] .mx-auto.max-w-2xl').length;
    for (const narrow of [
      <AgentScreen key="agent" console={SAMPLE_CONSOLE} {...sampleAgent("billing")} />,
      <OrgChartScreen key="chart" console={SAMPLE_CONSOLE} agents={SAMPLE_AGENTS} />,
    ]) {
      const { unmount } = show(narrow);
      expect(centered()).toBe(1);
      unmount();
    }
    show(<AgentsScreen console={SAMPLE_CONSOLE} agents={SAMPLE_AGENTS} />);
    expect(centered()).toBe(0);
  });

  it("labels sample data and links a message to its webhook receipt", () => {
    show(<InboxScreen console={SAMPLE_CONSOLE} inbox={sampleInbox(undefined, "msg_invoice")} delivery={DELIVERY} />);
    expect(screen.getByText("Sample data")).toBeInTheDocument();
    expect(screen.queryByText("Coming soon")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Invoice 2041 for November" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View delivery" })).toHaveAttribute("href", "/demo/webhooks?message=msg_invoice");
    expect(screen.getByRole("button", { name: "Copy address" })).toBeInTheDocument();
    expect(within(screen.getByRole("navigation", { name: "Messages" })).getAllByRole("link")).toHaveLength(4);
  });

  it("keeps live pages free of the sample label", () => {
    show(<InboxScreen console={live} inbox={emptyInbox} />);
    expect(screen.queryByText("Sample data")).not.toBeInTheDocument();
    expect(screen.queryByText("Coming soon")).not.toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByText("No messages yet.")).toBeInTheDocument();
  });

  it("offers to create a workspace and fills the address from the name", () => {
    show(<AgentsScreen console={{ ...live, workspaceName: null, setup: { open: [], canCreate: true } }} agents={[]} />);
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Acme Labs!" } });
    expect(screen.getByLabelText("Address")).toHaveValue("acme-labs");
    expect(screen.getByText("<agent>.acme-labs@agenticid.cloud")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create team" })).toBeEnabled();
  });

  it("offers to open the person's workspaces instead", () => {
    show(<AgentsScreen console={{ ...live, workspaceName: null, setup: { open: [{ orgId: "org_1", name: "Ada Co" }], canCreate: false } }} agents={[]} />);
    expect(screen.getByRole("button", { name: "Open Ada Co" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Create team" })).not.toBeInTheDocument();
  });

  it("says when the account has no workspace", () => {
    show(<AgentsScreen console={{ ...live, workspaceName: null }} agents={[]} />);
    expect(screen.getByText("No team yet")).toBeInTheDocument();
  });

  it("keeps the Agent column pinned while the table scrolls sideways", () => {
    show(<AgentsScreen console={SAMPLE_CONSOLE} agents={SAMPLE_AGENTS} />);
    expect(screen.getByRole("columnheader", { name: "Agent" })).toHaveStyle({ position: "sticky" });
    expect(screen.getByRole("link", { name: "Billing agent" }).closest("td")).toHaveStyle({ position: "sticky" });
    expect(screen.getByRole("columnheader", { name: "Address" })).not.toHaveStyle({ position: "sticky" });
  });

  it("searches agents and opens an agent's mail", () => {
    show(<AgentsScreen console={SAMPLE_CONSOLE} agents={SAMPLE_AGENTS} />);
    fireEvent.change(screen.getByRole("searchbox", { name: "Search" }), { target: { value: "billing" } });
    expect(screen.queryByText("Support agent")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open mail" })).toHaveAttribute("href", "/demo/inbox?agent=billing");
    expect(screen.getByRole("link", { name: "Billing agent" })).toHaveAttribute("href", "/demo/agents/billing");
    expect(screen.getByRole("link", { name: "Operations lead" })).toHaveAttribute("href", "/demo/agents/operations");
  });

  it("shows delivery results in words, and none on live until delivery exists", () => {
    const { unmount } = show(<WebhooksScreen console={SAMPLE_CONSOLE} deliveries={[DELIVERY]} message="msg_invoice" />);
    expect(screen.getByText("Delivered")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Show all" })).toHaveAttribute("href", "/demo/webhooks");
    unmount();
    show(<WebhooksScreen console={live} />);
    expect(screen.getByText("Webhooks are coming soon")).toBeInTheDocument();
  });

  it("groups the org chart by manager and keeps names separate from the section buttons", () => {
    show(<OrgChartScreen console={SAMPLE_CONSOLE} agents={SAMPLE_AGENTS} />);
    const lead = screen.getByRole("button", { name: "Operations lead: 2 reports" });
    expect(lead).toHaveAttribute("aria-expanded", "true");
    const manager = screen.getAllByRole("link", { name: /^Manager profile: / }).map((l) => [l.textContent, l.getAttribute("href")]);
    expect(manager).toEqual(expect.arrayContaining([["Manager profile: Operations lead", "/demo/agents/operations"]]));
    expect(new Set(manager.map(([name]) => name)).size).toBe(manager.length);
    expect(screen.getByRole("link", { name: "Research agent" })).toHaveAttribute("href", "/demo/agents/research");
    fireEvent.click(screen.getByRole("button", { name: "Support agent: 1 report" }));
    expect(screen.queryByRole("link", { name: "Research agent" })).not.toBeInTheDocument();
  });

  it("shows an unknown manager without a link", () => {
    const orphan = { ...SAMPLE_AGENTS[0]!, manager: { slug: null, name: "Unknown manager" } };
    show(<OrgChartScreen console={SAMPLE_CONSOLE} agents={[orphan]} />);
    expect(screen.getByRole("button", { name: "Unknown manager: 1 report" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Manager profile" })).not.toBeInTheDocument();
  });

  it("shows an agent's manager, reports and mail, or says it is not found", () => {
    const { unmount } = show(<AgentScreen console={SAMPLE_CONSOLE} {...sampleAgent("support")} />);
    expect(screen.getByRole("heading", { level: 2, name: "Support agent" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Operations lead" })).toHaveAttribute("href", "/demo/agents/operations");
    expect(screen.getByRole("link", { name: "Research agent" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open mail" })).toHaveAttribute("href", "/demo/inbox?agent=support");
    unmount();
    show(<AgentScreen console={SAMPLE_CONSOLE} {...sampleAgent("nobody")} />);
    expect(screen.getByText("Agent not found")).toBeInTheDocument();
  });

  it("shows read-only settings, and says what is coming soon, on the sample too", () => {
    const { unmount } = show(<SettingsScreen console={SAMPLE_CONSOLE} settings={SAMPLE_SETTINGS} />);
    fireEvent.click(screen.getByRole("tab", { name: "Members" }));
    expect(screen.getByText("Members are coming soon")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Billing" }));
    expect(screen.getByText("Billing is coming soon")).toBeInTheDocument();
    unmount();
    show(<SettingsScreen console={live} settings={{ members: null, apiKeys: null, domain: null, audit: [] }} />);
    fireEvent.click(screen.getByRole("tab", { name: "API keys" }));
    expect(screen.getByText("API keys are coming soon")).toBeInTheDocument();
  });
});

const message = (id: string, subject: string): InboxMessage => ({
  id,
  direction: "in",
  threadId: id,
  toName: "",
  toAddress: "",
  subject,
  fromName: "Sender",
  fromAddress: "sender@example.com",
  agent: { slug: "billing", name: "Billing agent", address: "billing.acme@agenticid.cloud" },
  receivedAt: Date.UTC(2026, 11, 8),
  attachmentCount: 0,
});

describe("app frame", () => {
  beforeEach(() => vi.clearAllMocks());

  it("offers Home, Search, Agents, Inbox, Drive, Databases, Repositories, Calendar, Tasks and Settings only", () => {
    show(<SettingsScreen console={live} settings={{ members: null, apiKeys: null, domain: null, audit: [] }} />);
    const nav = within(screen.getByRole("navigation", { name: "Console" }));
    expect(nav.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual(["/app", "/app/search", "/app/agents", "/app/inbox", "/app/drive", "/app/databases", "/app/repositories", "/app/calendar", "/app/tasks", "/app/settings"]);
    expect(nav.getByRole("link", { name: "Settings" })).toHaveAttribute("aria-current", "page");
    expect(screen.queryByText(/Org chart|Webhooks/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Invite Team/ })).toBeDisabled();
  });

  it("keeps the account, profile and sign out in the top right menu", async () => {
    show(<InboxScreen console={live} inbox={emptyInbox} />);
    expect(screen.queryByText("ana@example.com")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Account" }));
    expect(await screen.findByText("ana@example.com")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("menuitem", { name: "Manage account" }));
    expect(authCalls.manageAccount).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Account" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Sign out" }));
    expect(authCalls.signOut).toHaveBeenCalled();
    // A full load of /sign-out: it clears the cookies the server reads, then shows sign-in.
    await vi.waitFor(() => expect(loadPage).toHaveBeenCalledWith("/sign-out"));
  });

  it("offers the sample a way back to the site instead", async () => {
    show(<HomeScreen console={SAMPLE_CONSOLE} home={SAMPLE_HOME} />);
    fireEvent.click(screen.getByRole("button", { name: "Account" }));
    expect(await screen.findByRole("menuitem", { name: "Back to site" })).toHaveAttribute("href", SITE_URL);
    expect(screen.queryByRole("menuitem", { name: "Sign out" })).not.toBeInTheDocument();
  });

  it("jumps to a page or an agent from the search, also with Command-K", async () => {
    show(<HomeScreen console={SAMPLE_CONSOLE} home={SAMPLE_HOME} />);
    fireEvent.keyDown(window, { key: "k", metaKey: true });
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByRole("option", { name: "Inbox" })).toBeInTheDocument();
    fireEvent.click(dialog.getByRole("option", { name: /Billing agent/ }));
    expect(router.visit).toHaveBeenCalledWith("/demo/agents/billing");
  });

  it("names the open agent in the breadcrumb", () => {
    show(<AgentScreen console={SAMPLE_CONSOLE} {...sampleAgent("support")} />);
    const trail = within(screen.getByRole("navigation", { name: "breadcrumb" }));
    expect(trail.getByRole("link", { name: "Agents" })).toHaveAttribute("href", "/demo/agents");
    expect(trail.getByText("Support agent")).toBeInTheDocument();
  });
});

describe("inbox", () => {
  beforeEach(() => vi.clearAllMocks());

  it("says that delivery is off, and shows no empty panes", () => {
    show(<InboxScreen console={live} inbox={{ ...emptyInbox, deliveryOn: false }} />);
    expect(screen.getByRole("status")).toHaveTextContent("Mail delivery isn't switched on yet.");
    expect(screen.queryByText("No messages yet.")).not.toBeInTheDocument();
  });

  it("searches with Enter, keeping the agent, and clears a search with no match", () => {
    show(<InboxScreen console={live} inbox={{ ...emptyInbox, agentFilter: "billing", q: "zzz" }} />);
    expect(screen.getByText("No messages match.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Clear" })).toHaveAttribute("href", "/app/inbox?agent=billing");
    const box = screen.getByRole("searchbox", { name: "Search subject or sender" });
    fireEvent.change(box, { target: { value: " invoice " } });
    fireEvent.submit(screen.getByRole("search"));
    expect(router.visit).toHaveBeenCalledWith("/app/inbox?agent=billing&q=invoice");
    const submit = screen.getByRole("button", { name: "Search mail" });
    expect(submit).toHaveAttribute("type", "submit");
    expect(submit).toHaveTextContent("Search");
    expect(screen.getByRole("search")).toContainElement(submit);
  });

  it("shows sent mail with a Sent label and the conversation of the open message", () => {
    const sent = { ...message("msg_out", "Re: Invoice"), direction: "out" as const, toName: "The Sender", toAddress: "sender@example.com", threadId: "msg_in" };
    const received = { ...message("msg_in", "Invoice"), threadId: "msg_in" };
    const selected = {
      ...sent,
      body: "We will pay.",
      files: [],
      rawHref: null,
      recipients: [{ address: "sender@example.com", name: "The Sender" }],
      conversation: [received, sent],
    };
    show(<InboxScreen console={live} inbox={{ ...emptyInbox, messages: [sent, received], selected }} />);
    expect(screen.getAllByText("Sent").length).toBeGreaterThan(0);
    expect(screen.getAllByText("To The Sender").length).toBeGreaterThan(0);
    expect(screen.getByText("The Sender <sender@example.com>")).toBeInTheDocument();
    const conversation = within(screen.getByRole("navigation", { name: "Conversation" }));
    expect(conversation.getAllByRole("link").map((l) => l.getAttribute("href"))).toEqual(["/app/inbox?message=msg_in", "/app/inbox?message=msg_out"]);
    expect(screen.queryByRole("link", { name: "Original email" })).not.toBeInTheDocument();
  });

  it("appends older messages and says when that fails", async () => {
    const inbox = { ...emptyInbox, q: "inv", messages: [message("msg_2", "Newer invoice")], next: "5.msg_2" };
    show(<InboxScreen console={live} inbox={inbox} />);
    api.mockRejectedValueOnce(new Error("offline"));
    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load more.");
    api.mockResolvedValueOnce({ messages: [message("msg_1", "Older invoice")], next: null });
    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    expect(await screen.findByText("Older invoice")).toBeInTheDocument();
    expect(api).toHaveBeenLastCalledWith("/api/messages", { query: { before: "5.msg_2", q: "inv" } });
    expect(screen.getByText("Newer invoice")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Load more" })).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
