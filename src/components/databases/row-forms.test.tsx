import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Database, Row, Table } from "@/lib/databases/types";
import { RowSheet } from "./row-forms";

const database: Database = {
  id: "db_crm",
  name: "CRM",
  description: "",
  status: "active",
  scope: { type: "personal", teamId: null, teamName: null },
  role: "editor",
  creator: { id: "ag_ada", name: "Ada" },
  storage: "ready",
  usage: { usedBytes: 1, limitBytes: 10, availableBytes: 9, measuredAt: 1, state: "measured", ratio: 0 },
  createdAt: 1,
  updatedAt: 1,
};
const table: Table = {
  key: "orders",
  label: "Orders",
  position: 0,
  archived: false,
  updatedAt: 5,
  fields: [
    { id: "f1", name: "units", type: "integer", key: "units__integer", label: "Units", required: false, default: null, settings: {}, position: 0, archived: false, updatedAt: 1 },
    { id: "f2", name: "note", type: "short_text", key: "note__text", label: "Note", required: false, default: null, settings: {}, position: 1, archived: false, updatedAt: 1 },
  ],
};
const directory = { agents: [], nameOf: (id: string | null | undefined) => id ?? "" };
const context = { agent: "ada", databaseId: "db_crm", tables: [table], directory, labels: {} };

const row = (version: number, data: Row["data"]): Row => ({ id: "row_1", version, createdAt: 1, updatedAt: version, createdBy: "ag_ada", updatedBy: "ag_ada", archivedAt: null, data });
const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));

/** The row as the server holds it; PATCH answers like the real one: 409 on a stale version, 428 without one. */
function serve(initial: { current: Row }, opts: { forgetVersion?: boolean } = {}) {
  const patches: { version: unknown; data: Record<string, unknown> }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), "https://app.example.com");
      const method = init?.method ?? "GET";
      if (url.pathname.endsWith("/timeline")) return json({ entries: [], counts: { all: 0, comments: 0, activity: 0 }, next: null });
      if (method === "PATCH") {
        const body = JSON.parse(String(init?.body)) as { version?: number; data: Record<string, unknown> };
        patches.push({ version: body.version, data: body.data });
        if (opts.forgetVersion && patches.length === 1) return json({ error: { code: "version_required", message: "x" } }, 428);
        if (body.version === undefined) return json({ error: { code: "version_required", message: "x" } }, 428);
        if (body.version !== initial.current.version) return json({ error: { code: "version_conflict", message: "x" } }, 409);
        initial.current = row(body.version + 1, { ...initial.current.data, ...body.data } as Row["data"]);
        return json({ row: initial.current });
      }
      return json({ row: initial.current });
    }),
  );
  return patches;
}

const open = () =>
  render(<RowSheet rowId="row_1" onClose={vi.fn()} onSaved={vi.fn()} onArchived={vi.fn()} onSchemaStale={vi.fn()} agent="ada" database={database} table={table} context={context} directory={directory} />);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("a record edit that meets someone else's change", () => {
  const start = async () => {
    const state = { current: row(1, { units__integer: 10, note__text: "first" }) };
    const patches = serve(state);
    const user = userEvent.setup();
    open();
    const units = await screen.findByLabelText("Units");
    // Someone else saves first: units 12 and a new note.
    state.current = row(2, { units__integer: 12, note__text: "theirs" });
    await user.clear(units);
    await user.type(units, "14");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await screen.findByText("Someone else changed this record");
    return { user, patches, state };
  };

  it("keeps the draft, lists what each of you holds and offers the two choices", async () => {
    await start();
    expect(screen.getByLabelText("Units")).toHaveValue("14");
    expect(screen.getByText("Units: you 14, now 12")).toBeInTheDocument();
    // The note was changed by them only: not a decision, not listed.
    expect(screen.queryByText(/^Note:/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Keep my changes and save" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Reload record" })).toBeInTheDocument();
  });

  it("does not resend by itself, and Keep my changes sends the new version with the changed fields only", async () => {
    const { user, patches } = await start();
    expect(patches).toHaveLength(1);
    expect(patches[0]).toEqual({ version: 1, data: { units__integer: 14 } });
    await user.click(screen.getByRole("button", { name: "Keep my changes and save" }));
    await waitFor(() => expect(patches).toHaveLength(2));
    expect(patches[1]).toEqual({ version: 2, data: { units__integer: 14 } });
  });

  it("Reload record drops the draft and shows the latest values", async () => {
    const { user } = await start();
    await user.click(screen.getByRole("button", { name: "Reload record" }));
    await waitFor(() => expect(screen.getByLabelText("Units")).toHaveValue("12"));
    expect(screen.getByLabelText("Note")).toHaveValue("theirs");
    expect(screen.queryByText("Someone else changed this record")).not.toBeInTheDocument();
  });

  it("stays editable meanwhile, and a second conflict refreshes the list", async () => {
    const { user, patches, state } = await start();
    await user.clear(screen.getByLabelText("Units"));
    await user.type(screen.getByLabelText("Units"), "15");
    // Another change lands before the person decides.
    state.current = row(3, { units__integer: 13, note__text: "theirs" });
    await user.click(screen.getByRole("button", { name: "Keep my changes and save" }));
    await waitFor(() => expect(patches).toHaveLength(2));
    expect(patches[1]).toEqual({ version: 2, data: { units__integer: 15 } });
    expect(await screen.findByText("Units: you 15, now 13")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Keep my changes and save" }));
    await waitFor(() => expect(patches).toHaveLength(3));
    expect(patches[2]).toEqual({ version: 3, data: { units__integer: 15 } });
  });

  it("treats version_required like a conflict: the draft stays and the same choice is offered", async () => {
    serve({ current: row(1, { units__integer: 10, note__text: "first" }) }, { forgetVersion: true });
    const user = userEvent.setup();
    open();
    const units = await screen.findByLabelText("Units");
    await user.clear(units);
    await user.type(units, "14");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("Someone else changed this record")).toBeInTheDocument();
    expect(screen.getByLabelText("Units")).toHaveValue("14");
    expect(screen.getByRole("button", { name: "Reload record" })).toBeInTheDocument();
  });
});
