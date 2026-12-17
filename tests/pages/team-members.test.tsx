import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { RouterContext, SharedContext } from "@void/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TeamMembers } from "@/components/teams/team-members";
import type { Console } from "@/lib/console/types";
import { teamsApi, type Member, type Team } from "@/lib/teams/api";

vi.mock("@/lib/auth-client", async () => (await import("../support/auth-mock")).authClientMock());
vi.mock("void/client", () => ({ fetch: vi.fn() }));
vi.mock("@/lib/navigate", () => ({ loadPage: vi.fn() }));
vi.mock("@/lib/teams/api", async (original) => {
  const actual = await original<typeof import("@/lib/teams/api")>();
  return { ...actual, teamsApi: { ...actual.teamsApi, members: vi.fn() } };
});

const console_: Console = { mode: "live", basePath: "/app", workspaceName: "Acme", account: { name: "Ana", email: "ana@example.com" }, agents: [] as Console["agents"] };
const TOTAL = 73;
const team = { id: "tm_big", name: "Big", kind: "custom", automatic: false, status: "active", can: { removeMembers: false, changeRoles: false } } as unknown as Team;
const person = (i: number): Member => ({ agentId: `ag_${i}`, slug: `m${i}`, name: `Member ${i}`, title: "", status: "active", role: i === 0 ? "owner" : "member", automatic: false, joinedAt: "2026-12-09T10:00:00Z", avatar: { shape: "soft", eyes: "oval", color: "rose" } });

/** The server's paging, in memory: a cursor is the offset of the first row. */
const members = vi.mocked(teamsApi.members);
beforeEach(() => {
  members.mockReset();
  members.mockImplementation((async (_team: string, opts: { limit?: number; cursor?: string | null } = {}) => {
    const start = Number(opts.cursor ?? 0) || 0;
    const size = opts.limit ?? 20;
    const rows = Array.from({ length: TOTAL }, (_, i) => person(i)).slice(start, start + size);
    return { members: rows, total: TOTAL, next: start + size < TOTAL ? String(start + size) : null };
  }) as never);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const show = (view: "cards" | "list") =>
  render(
    <SharedContext.Provider value={{ user: null } as never}>
      <RouterContext.Provider value={{ visit: vi.fn() } as never}>
        <TeamMembers console={console_} team={team} view={view} onView={vi.fn()} q="" onSearch={vi.fn()} refresh={0} onChanged={vi.fn()} />
      </RouterContext.Provider>
    </SharedContext.Provider>,
  );

const at = (width: number) => Object.defineProperty(window, "innerWidth", { configurable: true, value: width });
const last = () => members.mock.calls.at(-1)![1] as { limit: number; cursor: string | null };

describe("the team's members as Cards", () => {
  it.each([
    [1440, 30],
    [768, 20],
    [390, 10],
  ])("asks for ten rows a page at %ipx wide: %i cards", async (width, size) => {
    at(width);
    show("cards");
    await waitFor(() => expect(screen.getByText(`1–${size} of ${TOTAL} agents`)).toBeTruthy());
    expect(last().limit).toBe(size);
    expect(screen.getAllByRole("link", { name: /^View profile of Member/ }).length).toBe(size);
  });

  it("pages forward and back with Previous and Next, and ends on the short last page", async () => {
    at(390);
    show("cards");
    await waitFor(() => expect(screen.getByText(`1–10 of ${TOTAL} agents`)).toBeTruthy());
    const next = () => screen.getByLabelText("Go to next page");
    const previous = () => screen.getByLabelText("Go to previous page");
    expect(previous().getAttribute("aria-disabled")).toBe("true");
    for (let page = 2; page <= 8; page++) {
      await act(async () => void fireEvent.click(next()));
      const to = Math.min(page * 10, TOTAL);
      await waitFor(() => expect(screen.getByText(`${(page - 1) * 10 + 1}–${to} of ${TOTAL} agents`)).toBeTruthy());
    }
    expect(screen.getAllByRole("link", { name: /^View profile of Member/ })).toHaveLength(3); // 73 = seven pages of ten and a page of three
    expect(next().getAttribute("aria-disabled")).toBe("true");
    expect(last().cursor).toBe("70");
    await act(async () => void fireEvent.click(previous()));
    await waitFor(() => expect(screen.getByText(`61–70 of ${TOTAL} agents`)).toBeTruthy());
    expect(next().getAttribute("aria-disabled")).toBe("false");
  });

  it("holds 25 rows a page in the List view whatever the width", async () => {
    at(390);
    show("list");
    await waitFor(() => expect(screen.getByText(`1–25 of ${TOTAL} agents`)).toBeTruthy());
    expect(last().limit).toBe(25);
  });
});
