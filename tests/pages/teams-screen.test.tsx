import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { RouterContext, SharedContext } from "@void/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TeamsScreen } from "@/components/teams/teams-screen";
import type { Console } from "@/lib/console/types";
import { teamsApi, type Team } from "@/lib/teams/api";

vi.mock("@/lib/auth-client", async () => (await import("../support/auth-mock")).authClientMock());
vi.mock("void/client", () => ({ fetch: vi.fn() }));
vi.mock("@/lib/navigate", () => ({ loadPage: vi.fn() }));
vi.mock("@/components/teams/team-pane", () => ({ TeamPane: ({ team }: { team: Team }) => <p>Pane of {team.name}</p> }));
vi.mock("@/lib/teams/api", async (original) => {
  const actual = await original<typeof import("@/lib/teams/api")>();
  return { ...actual, teamsApi: { ...actual.teamsApi, teams: vi.fn() } };
});

const console_: Console = { mode: "live", basePath: "/app", workspaceName: "Acme", account: { name: "Ana", email: "ana@example.com" }, agents: [] as Console["agents"] };
const all = { id: "tm_all", name: "All Agents", kind: "all_agents", default: true, automatic: true, status: "active" } as unknown as Team;
const teams = vi.mocked(teamsApi.teams);

beforeEach(() => teams.mockReset());
afterEach(cleanup);

const show = () =>
  render(
    <SharedContext.Provider value={{ user: null } as never}>
      <RouterContext.Provider value={{ visit: vi.fn() } as never}>
        <TeamsScreen console={console_} agents={[]} creation={null} initial={{ team: null, view: "cards", q: "" }} />
      </RouterContext.Provider>
    </SharedContext.Provider>,
  );

describe("the team directory when there is nothing to show", () => {
  it("shows one no-results message for a search with no match, and Clear search brings the teams back", async () => {
    teams.mockImplementation((async (opts: { q?: string }) => ({ teams: opts?.q ? [] : [all] })) as never);
    show();
    await screen.findByText("Pane of All Agents");
    fireEvent.change(screen.getByRole("searchbox", { name: "Search teams" }), { target: { value: "zzz" } });
    expect(await screen.findByText("No team matches")).toBeInTheDocument();
    expect(screen.queryByText("No teams yet")).not.toBeInTheDocument();
    expect(screen.getAllByText(/No team matches/)).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    await waitFor(() => expect(screen.getByText("Pane of All Agents")).toBeInTheDocument());
    expect(screen.getByRole("searchbox", { name: "Search teams" })).toHaveValue("");
  });

  it("keeps No teams yet for a workspace with no teams", async () => {
    teams.mockResolvedValue({ teams: [] } as never);
    show();
    expect(await screen.findByText("No teams yet")).toBeInTheDocument();
    expect(screen.queryByText("No team matches")).not.toBeInTheDocument();
  });
});
