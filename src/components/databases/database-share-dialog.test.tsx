import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Database, Grant } from "@/lib/databases/types";
import { DatabaseShareDialog } from "./database-share-dialog";

const database: Database = {
  id: "db_crm",
  name: "CRM",
  description: "",
  status: "active",
  scope: { type: "personal", teamId: null, teamName: null },
  role: "owner",
  creator: { id: "ag_ada", name: "Ada" },
  storage: "ready",
  usage: { usedBytes: 1, limitBytes: 10, availableBytes: 9, measuredAt: 1, state: "measured", ratio: 0 },
  createdAt: 1,
  updatedAt: 1,
};
const candidates = {
  agents: [{ id: "ag_bob", name: "Bob", slug: "bob" }],
  teams: [{ id: "tm_all", name: "All Agents", kind: "all_agents", label: "All Agents" }],
  people: [{ id: "us_ana", name: "Ana Diaz", email: "ana@example.com" }],
  workspace: { id: "ws_1", name: "Acme" },
};
const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));

/** A tiny server for the sharing routes, holding the grants in memory. */
function serve(fail?: { code: string; message: string; status: number }) {
  const grants: Grant[] = [];
  const calls: { method: string; path: string; body: unknown }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), "https://app.example.com");
      const method = init?.method ?? "GET";
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      calls.push({ method, path: url.pathname, body });
      const path = url.pathname.replace("/api/databases/db_crm", "");
      if (method === "GET" && path === "/grants") return json({ grants });
      if (method === "GET" && path === "/candidates") return json(candidates);
      if (method === "POST" && path === "/grants") {
        if (fail) return json({ error: { code: fail.code, message: fail.message } }, fail.status);
        const subject =
          body.subjectType === "user"
            ? { type: "user", id: body.subjectId, name: "Ana Diaz", email: "ana@example.com" }
            : body.subjectType === "workspace"
              ? { type: "workspace", id: body.subjectId, name: "Acme" }
              : { type: body.subjectType, id: body.subjectId, name: "Bob" };
        const grant = { id: `dg_${grants.length + 1}`, subject, role: body.role, createdAt: 1, updatedAt: 1 } as Grant;
        grants.push(grant);
        return json({ grant });
      }
      const one = path.match(/^\/grants\/(.+)$/);
      if (one && method === "PATCH") {
        const grant = grants.find((g) => g.id === one[1])!;
        grant.role = body.role;
        return json({ grant });
      }
      if (one && method === "DELETE") {
        grants.splice(grants.findIndex((g) => g.id === one[1]), 1);
        return json({ id: one[1], revoked: true });
      }
      return json({ error: { code: "not_found", message: "No such route" } }, 404);
    }),
  );
  return calls;
}

const open = () => render(<DatabaseShareDialog agent="ada" database={database} open onOpenChange={() => {}} onChanged={() => {}} />);

async function pick(trigger: string | RegExp, option: string | RegExp) {
  const user = userEvent.setup();
  await user.click(await screen.findByRole("combobox", { name: trigger }));
  await user.click(await screen.findByRole("option", { name: option }));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("share dialog", () => {
  it("explains each kind of access in plain words", async () => {
    serve();
    open();
    await screen.findByText("Nobody else has access yet.");
    expect(screen.getByText(/Agent: one active agent/)).toBeInTheDocument();
    await pick("Who to give access to", "Team");
    expect(screen.getByText(/All Agents: every active agent of this workspace \(and a signed-in person acting as one\)/)).toBeInTheDocument();
    await pick("Who to give access to", "Person");
    expect(screen.getByText(/A person: that person in this console, whatever agent they act as/)).toBeInTheDocument();
    expect(screen.getByText(/member of this workspace who has signed in/)).toBeInTheDocument();
    await pick("Who to give access to", "Whole workspace");
    expect(screen.getByText("Whole workspace: every agent and every member.")).toBeInTheDocument();
  });

  it("grants a person and the whole workspace, changes a role and revokes", async () => {
    const calls = serve();
    open();
    await pick("Who to give access to", "Person");
    await pick("Choose a person", /Ana Diaz/);
    fireEvent.click(screen.getByRole("button", { name: "Grant access" }));
    const list = await screen.findByText("Who has access");
    const section = list.parentElement!;
    expect(await within(section).findByText("Ana Diaz")).toBeInTheDocument();
    expect(within(section).getByText("ana@example.com")).toBeInTheDocument();
    expect(within(section).getByText("Person")).toBeInTheDocument();
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({ subjectType: "user", subjectId: "us_ana", role: "viewer" });

    await pick("Who to give access to", "Whole workspace");
    expect(screen.getByText("Acme")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Grant access" }));
    await waitFor(() => expect(within(section).getByText("Workspace")).toBeInTheDocument());
    expect(within(section).getByText("Acme")).toBeInTheDocument();
    expect(calls.filter((c) => c.method === "POST").at(-1)?.body).toEqual({ subjectType: "workspace", subjectId: "ws_1", role: "viewer" });
    // The workspace is already granted: it cannot be granted twice.
    expect(screen.getByRole("button", { name: "Grant access" })).toBeDisabled();

    await pick("Role of Acme", "Editor");
    await waitFor(() => expect(calls.some((c) => c.method === "PATCH" && (c.body as { role: string }).role === "editor")).toBe(true));
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Role of Acme" })).toHaveTextContent("Editor"));

    fireEvent.click(screen.getByRole("button", { name: "Remove Ana Diaz" }));
    await waitFor(() => expect(screen.queryByText("Ana Diaz")).not.toBeInTheDocument());
    expect(calls.some((c) => c.method === "DELETE")).toBe(true);
  });

  it.each([
    [422, "invalid_subject", "Pick a member of this workspace who has signed in to AgenticID"],
    [503, "members_unavailable", "The workspace members cannot be read right now. Try again in a moment"],
  ])("shows the %i %s answer next to the form", async (status, code, message) => {
    serve({ status, code, message });
    open();
    await pick("Who to give access to", "Person");
    await pick("Choose a person", /Ana Diaz/);
    fireEvent.click(screen.getByRole("button", { name: "Grant access" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(screen.getByText("Nobody else has access yet.")).toBeInTheDocument();
  });
});
