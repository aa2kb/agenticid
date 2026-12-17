import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fetch } from "void/client";
import { HomeScreen } from "@/components/console/home-screen";
import { SettingsScreen } from "@/components/console/settings-screen";
import { actionLabel } from "@/lib/console/format";
import type { Console, HomeData } from "@/lib/console/types";
import { SAMPLE_CONSOLE, SAMPLE_HOME, SAMPLE_SETTINGS } from "@/lib/demo/data";

const router = { refresh: vi.fn(async () => {}), visit: vi.fn(async () => {}) };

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
vi.mock("void/client", () => ({ fetch: vi.fn(), FetchError: class extends Error {} }));
const api = vi.mocked(fetch as unknown as (path: string, options?: unknown) => Promise<unknown>);
const live: Console = { mode: "live", basePath: "/app", workspaceName: "Acme", account: { name: "Ada", email: "ada@example.com" }, agents: [] };

const busy: HomeData = {
  agentCount: 3,
  activeAgents: 2,
  deactivatedAgents: 1,
  days: [0, 0, 0, 0, 0, 0, 8, 0, 0, 0, 0, 0, 0, 12],
  messageCount: 40,
  storedBytes: 3 * 1024 * 1024,
  busiest: [{ slug: "billing", name: "Billing", count: 1 }],
  activity: [{ id: "au_1", at: Date.UTC(2026, 11, 8, 9), action: "agent.created", actor: "member u1", target: "agent a1" }],
  deliveryOn: true,
  creation: { allowed: true, suffix: ".acme@agenticid.cloud" },
};
const empty: HomeData = { ...busy, agentCount: 0, activeAgents: 0, deactivatedAgents: 0, days: Array(14).fill(0), messageCount: 0, storedBytes: 0, busiest: [], activity: [] };

const main = () => within(document.querySelector('[data-slot="sidebar-inset"]') as HTMLElement);
const cell = (title: string) => within(main().getByRole("heading", { name: title }).closest('[data-slot="frame-panel"]') as HTMLElement);

beforeEach(() => {
  api.mockReset();
  router.visit.mockClear();
});

describe("Home", () => {
  it("shows the numbers, the change in words and a hidden chart", () => {
    render(<HomeScreen console={live} home={busy} />);
    expect(cell("Agents").getByText("2")).toBeInTheDocument();
    expect(cell("Agents").getByText("1 deactivated")).toBeInTheDocument();
    const week = cell("Messages, 7 days");
    expect(week.getByText("12")).toBeInTheDocument();
    expect(week.getByText("+4")).toBeInTheDocument();
    expect(week.getByText("12 this week, 4 more than last week")).toBeInTheDocument();
    expect(document.querySelector('[data-slot="chart"]')).toHaveAttribute("aria-hidden", "true");
    expect(cell("Messages, all time").getByText("40")).toBeInTheDocument();
    expect(cell("Stored mail").getByText("3.0 MB")).toBeInTheDocument();
    expect(screen.queryByText("Delivery off")).not.toBeInTheDocument();
  });

  it("shows no change badge without a week before", () => {
    render(<HomeScreen console={live} home={{ ...busy, days: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3] }} />);
    expect(cell("Messages, 7 days").queryByText("+3")).not.toBeInTheDocument();
  });

  it("links the busiest agents to their profiles and activity to the audit tab", () => {
    render(<HomeScreen console={live} home={busy} />);
    expect(main().getByRole("link", { name: /Billing/ })).toHaveAttribute("href", "/app/agents/billing");
    expect(main().getByRole("link", { name: /Billing/ })).toHaveTextContent("1 message");
    expect(main().getByRole("link", { name: /Agent created/ })).toHaveAttribute("href", "/app/settings?panel=audit");
    expect(main().queryByRole("button", { name: /agent/i })).not.toBeInTheDocument();
  });

  it("offers an empty workspace one thing, and opens the new agent", async () => {
    api.mockResolvedValueOnce({ agent: { slug: "billing", name: "Billing", address: "billing.acme@agenticid.cloud" } });
    render(<HomeScreen console={live} home={{ ...empty, deliveryOn: false }} />);
    expect(screen.getByText("Delivery off")).toBeInTheDocument();
    expect(document.querySelector('[data-slot="chart"]')).toBeNull();
    expect(screen.queryByText("Busiest agents, 30 days")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add your first agent" }));
    fireEvent.change(screen.getByLabelText("First name"), { target: { value: "Billing" } });
    fireEvent.click(screen.getByRole("button", { name: "Add agent" }));
    await waitFor(() => expect(router.visit).toHaveBeenCalledWith("/app/agents/billing"));
  });

  it("tells a member of an empty workspace why they cannot add one", () => {
    render(<HomeScreen console={live} home={{ ...empty, creation: { allowed: false, suffix: ".acme@agenticid.cloud" } }} />);
    expect(screen.getByRole("button", { name: "Add your first agent" })).toBeDisabled();
    expect(screen.getByText("Only team admins can add agents.")).toBeInTheDocument();
  });

  it("counts the sample from its own messages", () => {
    render(<HomeScreen console={SAMPLE_CONSOLE} home={SAMPLE_HOME} />);
    expect(SAMPLE_HOME.days.reduce((a, b) => a + b, 0)).toBe(SAMPLE_HOME.messageCount);
    expect(main().getByRole("link", { name: /Billing/ })).toHaveAttribute("href", expect.stringContaining("/demo/agents/"));
  });

  it("writes audit actions as words", () => {
    expect(actionLabel("message.received")).toBe("Message received");
    expect(actionLabel("api_key.rotated")).toBe("API key rotated");
  });

  it("opens Settings on the tab the link asks for", () => {
    render(<SettingsScreen console={SAMPLE_CONSOLE} settings={SAMPLE_SETTINGS} openOn="audit" />);
    expect(screen.getByRole("tab", { name: "Audit" })).toHaveAttribute("aria-selected", "true");
  });
});
