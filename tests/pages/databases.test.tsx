import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RouterContext, SharedContext } from "@void/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DatabasesScreen } from "@/components/databases/databases-screen";
import type { Console } from "@/lib/console/types";
import type { Database, Table } from "@/lib/databases/types";

vi.mock("@/lib/auth-client", async () => (await import("../support/auth-mock")).authClientMock());
vi.mock("void/client", () => ({ fetch: vi.fn() }));
vi.mock("@/lib/navigate", () => ({ loadPage: vi.fn() }));

const console_: Console = {
  mode: "live",
  basePath: "/app",
  workspaceName: "Acme",
  account: { name: "Ana", email: "ana@example.com" },
  agents: [
    { slug: "ada", name: "Ada" },
    { slug: "bob", name: "Bob" },
  ] as Console["agents"],
};

const show = (ui: ReactNode) =>
  render(
    <SharedContext.Provider value={{ user: null } as never}>
      <RouterContext.Provider value={{ visit: vi.fn() } as never}>{ui}</RouterContext.Provider>
    </SharedContext.Provider>,
  );

const database = (over: Partial<Database> = {}): Database => ({
  id: "db_crm",
  name: "CRM",
  description: "",
  status: "active",
  scope: { type: "personal", teamId: null, teamName: null },
  role: "owner",
  creator: { id: "ag_ada", name: "Ada" },
  storage: "ready",
  usage: { usedBytes: 1024, limitBytes: 10 * 1024 ** 3, availableBytes: 10 * 1024 ** 3 - 1024, measuredAt: 1_000, state: "measured", ratio: 0 },
  createdAt: 1,
  updatedAt: 1,
  ...over,
});
const customers: Table = {
  key: "customers",
  label: "Customers",
  position: 0,
  archived: false,
  updatedAt: 100,
  fields: [{ id: "f1", name: "name", type: "short_text", key: "name__text", label: "Name", required: true, default: null, settings: {}, position: 0, archived: false, updatedAt: 200 }],
};

const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
type Routes = Record<string, (url: URL, init?: RequestInit) => Promise<Response>>;
function serve(routes: Routes) {
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), "https://app.example.com");
      calls.push(`${init?.method ?? "GET"} ${url.pathname}${url.search}`);
      const route = routes[`${init?.method ?? "GET"} ${url.pathname}`];
      return route ? route(url, init) : json({ error: { code: "not_found", message: "No such route" } }, 404);
    }),
  );
  return calls;
}
const overview = { tables: [{ key: "customers", label: "Customers", fields: 1, rows: 2 }], totals: { tables: 1, rows: 2 } };

beforeEach(() => window.localStorage.clear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("databases screen", () => {
  it("says there are no databases yet and offers to create one", async () => {
    serve({ "GET /api/databases": () => json({ databases: [] }) });
    show(<DatabasesScreen console={console_} agent="ada" database={null} table={null} row={null} />);
    expect((await screen.findAllByText("No databases yet")).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: "New database" }).length).toBeGreaterThan(0);
  });

  it("asks for an agent when the workspace has none", async () => {
    show(<DatabasesScreen console={console_} agent={null} database={null} table={null} row={null} />);
    expect(await screen.findByText("Add an agent to use Databases")).toBeInTheDocument();
  });

  it("opens the first database's overview with its tables and usage", async () => {
    serve({
      "GET /api/databases": () => json({ databases: [database()] }),
      "GET /api/databases/db_crm/tables": () => json({ tables: [customers] }),
      "GET /api/databases/db_crm/overview": () => json(overview),
      "GET /api/databases/db_crm/candidates": () => json({ agents: [], teams: [] }),
    });
    show(<DatabasesScreen console={console_} agent="ada" database={null} table={null} row={null} />);
    expect(await screen.findByText("Customers")).toBeInTheDocument();
    expect(screen.queryByText("All databases")).not.toBeInTheDocument();
  });

  it("explains an unavailable service instead of crashing", async () => {
    serve({ "GET /api/databases": () => json({ error: { code: "databases_unavailable", message: "x" } }, 503) });
    show(<DatabasesScreen console={console_} agent="ada" database={null} table={null} row={null} />);
    expect(await screen.findByText("Couldn't load your databases")).toBeInTheDocument();
    expect(screen.getAllByText(/Databases aren't available right now/).length).toBeGreaterThan(0);
  });

  it("offers Check again while the storage is being set up, and provisions once", async () => {
    let storage: "provisioning" | "ready" = "provisioning";
    const calls = serve({
      "GET /api/databases": () => json({ databases: [database({ storage })] }),
      "POST /api/databases/db_crm/provision": () => {
        storage = "ready";
        return json({ database: database() });
      },
      "GET /api/databases/db_crm/tables": () => json({ tables: [customers] }),
      "GET /api/databases/db_crm/overview": () => json(overview),
      "GET /api/databases/db_crm/candidates": () => json({ agents: [], teams: [] }),
    });
    show(<DatabasesScreen console={console_} agent="ada" database="db_crm" table={null} row={null} />);
    expect(await screen.findByText("Customers")).toBeInTheDocument();
    expect(calls.filter((c) => c.startsWith("POST /api/databases/db_crm/provision"))).toHaveLength(1);
  });

  it("shows Retry when the storage failed", async () => {
    const calls = serve({
      "GET /api/databases": () => json({ databases: [database({ storage: "failed" })] }),
      "POST /api/databases/db_crm/provision": () => json({ database: database({ storage: "failed" }) }),
    });
    show(<DatabasesScreen console={console_} agent="ada" database="db_crm" table={null} row={null} />);
    fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
    await waitFor(() => expect(calls).toContain("POST /api/databases/db_crm/provision?agent=ada"));
  });

  it("opens a table from the address and asks the server for rows", async () => {
    const calls = serve({
      "GET /api/databases": () => json({ databases: [database()] }),
      "GET /api/databases/db_crm/tables": () => json({ tables: [customers] }),
      "GET /api/databases/db_crm/tables/customers/rows": () => json({ rows: [], next: null, total: 0, labels: {} }),
      "GET /api/databases/db_crm/candidates": () => json({ agents: [], teams: [] }),
    });
    show(<DatabasesScreen console={console_} agent="ada" database="db_crm" table="customers" row={null} />);
    expect(await screen.findByText("No rows")).toBeInTheDocument();
    expect(screen.getByRole("searchbox", { name: "Search rows" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add row" })).toBeInTheDocument();
    expect(calls.some((c) => c.startsWith("GET /api/databases/db_crm/tables/customers/rows?agent=ada&limit=50"))).toBe(true);
  });

  it("shows the field labels as column headers and sends the full key when sorting", async () => {
    const calls = serve({
      "GET /api/databases": () => json({ databases: [database()] }),
      "GET /api/databases/db_crm/tables": () => json({ tables: [customers] }),
      "GET /api/databases/db_crm/tables/customers/rows": () =>
        json({ rows: [{ id: "row_1", version: 1, createdAt: 1, updatedAt: 1, createdBy: "ag_ada", updatedBy: "ag_ada", archivedAt: null, data: { name__text: "Ada Lovelace" } }], next: null, total: 1, labels: {} }),
      "GET /api/databases/db_crm/candidates": () => json({ agents: [], teams: [] }),
    });
    show(<DatabasesScreen console={console_} agent="ada" database="db_crm" table="customers" row={null} />);
    expect(await screen.findByText("1 row")).toBeInTheDocument();
    const sort = await screen.findByRole("button", { name: /^Name, Short text\. Sort ascending/ });
    fireEvent.click(sort);
    await waitFor(() => expect(calls.some((c) => c.includes("sort=name__text"))).toBe(true));
  });

  it("never shows a missing table while the table just created is being opened", async () => {
    const orders: Table = { ...customers, key: "orders", label: "Orders", position: 1 };
    let created = false;
    const delay = <T,>(value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(value), 60));
    const calls = serve({
      "GET /api/databases": () => json({ databases: [database()] }),
      // After the table is created the list is read again, and the answer is slow.
      "GET /api/databases/db_crm/tables": () => (created ? delay(null).then(() => json({ tables: [customers, orders] })) : json({ tables: [customers] })),
      "POST /api/databases/db_crm/tables": () => {
        created = true;
        return json({ table: orders }, 201);
      },
      "GET /api/databases/db_crm/overview": () => json(overview),
      "GET /api/databases/db_crm/tables/orders/rows": () => json({ rows: [], next: null, total: 0, labels: {} }),
      "GET /api/databases/db_crm/candidates": () => json({ agents: [], teams: [], people: [], workspace: { id: "ws_1", name: "Acme" } }),
    });
    const missing = vi.fn();
    const watch = new MutationObserver(() => document.body.textContent?.includes("This table isn't available") && missing());
    watch.observe(document.body, { childList: true, subtree: true, characterData: true });
    show(<DatabasesScreen console={console_} agent="ada" database="db_crm" table={null} row={null} />);
    const user = userEvent.setup();
    await user.click((await screen.findAllByRole("button", { name: "New table" }))[0]!);
    await user.type(await screen.findByLabelText("Table key"), "orders");
    await user.click(screen.getByRole("button", { name: "Create table" }));
    expect(await screen.findByText("No rows")).toBeInTheDocument();
    watch.disconnect();
    expect(missing).not.toHaveBeenCalled();
    expect(screen.queryByText("This table isn't available")).not.toBeInTheDocument();
    expect(calls.filter((c) => c === "GET /api/databases/db_crm/tables?agent=ada").length).toBeGreaterThan(1);
  });

  it("still says a table isn't available when the reloaded list truly lacks it", async () => {
    serve({
      "GET /api/databases": () => json({ databases: [database()] }),
      "GET /api/databases/db_crm/tables": () => json({ tables: [customers] }),
      "GET /api/databases/db_crm/candidates": () => json({ agents: [], teams: [], people: [], workspace: { id: "ws_1", name: "Acme" } }),
    });
    show(<DatabasesScreen console={console_} agent="ada" database="db_crm" table="gone" row={null} />);
    expect(await screen.findByText("This table isn't available")).toBeInTheDocument();
  });
});

describe("the databases sidebar for the active team", () => {
  const owned = database({ id: "db_crm", name: "CRM" });
  const shared = database({ id: "db_ops", name: "Operations", role: "viewer", scope: { type: "team", teamId: "tm_ops", teamName: "Ops" }, creator: { id: "ag_bob", name: "Bob" } });
  const orders: Table = { ...customers, key: "orders", label: "Orders" };
  const routes = (list: Database[]): Routes => ({
    "GET /api/databases": () => json({ databases: list }),
    "GET /api/databases/db_crm/tables": () => json({ tables: [customers] }),
    "GET /api/databases/db_ops/tables": () => json({ tables: [orders] }),
    "GET /api/databases/db_crm/overview": () => json(overview),
    "GET /api/databases/db_ops/overview": () => json({ tables: [{ key: "orders", label: "Orders", fields: 1, rows: 0 }], totals: { tables: 1, rows: 0 } }),
    "GET /api/databases/db_crm/candidates": () => json({ agents: [], teams: [] }),
  });
  const sidebar = () => screen.getByLabelText("Databases navigation");

  it("has no agent switcher and no expand or collapse buttons", async () => {
    serve(routes([owned, shared]));
    show(<DatabasesScreen console={console_} agent="ada" database={null} table={null} row={null} />);
    await within(sidebar()).findByRole("button", { name: "Operations" });
    expect(screen.queryByRole("combobox", { name: "Act as agent" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^(Expand|Collapse) / })).not.toBeInTheDocument();
    expect(sidebar().querySelector("[aria-expanded]")).toBeNull();
  });

  it("lists owned and shared databases together, each with its tables one level below without opening anything", async () => {
    serve(routes([owned, shared]));
    show(<DatabasesScreen console={console_} agent="ada" database={null} table={null} row={null} />);
    const nav = within(sidebar());
    expect(await nav.findByRole("button", { name: "CRM" })).toBeInTheDocument();
    expect(nav.getByRole("button", { name: "Operations" })).toBeInTheDocument();
    expect(await nav.findByRole("button", { name: "Customers" })).toBeInTheDocument();
    expect(await nav.findByRole("button", { name: "Orders" })).toBeInTheDocument();
    // The tables sit in a list inside their database's own row, one level deep.
    const orderRow = nav.getByRole("button", { name: "Orders" }).closest("li");
    expect(orderRow?.parentElement?.closest("li")).toBe(nav.getByRole("button", { name: "Operations" }).closest("li"));
    expect(orderRow?.parentElement?.parentElement?.closest("ul")?.closest("li")).toBeNull();
  });

  it("keeps one storage ring per database, as the last control of its row, with the numbers in a tooltip", async () => {
    serve(routes([owned, shared]));
    show(<DatabasesScreen console={console_} agent="ada" database={null} table={null} row={null} />);
    const nav = within(sidebar());
    await nav.findByRole("button", { name: "Operations" });
    const rings = nav.getAllByRole("button", { name: /^Storage of / });
    expect(rings.map((ring) => ring.getAttribute("aria-label"))).toEqual([expect.stringContaining("Storage of CRM"), expect.stringContaining("Storage of Operations")]);
    for (const ring of rings) {
      const row = ring.closest("li");
      expect(row?.querySelector("[data-sidebar='menu-action']")).toBe(ring);
      // Right-aligned by the stock action position, not shifted for a second control.
      expect(ring.className).not.toMatch(/\bright-8\b/);
    }
    await userEvent.hover(rings[1]!);
    expect(await screen.findByText("Database storage")).toBeInTheDocument();
  });

  it("keeps the storage tooltip open after a click and draws no focusable chart layer inside the ring button", async () => {
    serve(routes([owned, shared]));
    show(<DatabasesScreen console={console_} agent="ada" database={null} table={null} row={null} />);
    const ring = (await within(sidebar()).findAllByRole("button", { name: /^Storage of / }))[0]!;
    // A focusable chart surface inside the button took the click's focus and closed the tooltip (#134 retest).
    expect(ring.querySelector("[tabindex]")).toBeNull();
    await userEvent.click(ring);
    expect(await screen.findByText("Database storage")).toBeInTheDocument();
    expect(ring).toHaveFocus();
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(screen.getByText("Database storage")).toBeInTheDocument();
  });

  it("opens the storage tooltip from the keyboard alone and Escape closes it for good, with focus kept on the ring", async () => {
    serve(routes([owned, shared]));
    show(<DatabasesScreen console={console_} agent="ada" database={null} table={null} row={null} />);
    const nav = within(sidebar());
    const ring = (await nav.findAllByRole("button", { name: /^Storage of / }))[0]!;
    const name = nav.getByRole("button", { name: "CRM" });
    name.focus();
    await userEvent.tab();
    expect(ring).toHaveFocus();
    expect(await screen.findByText("Database storage")).toBeInTheDocument();
    for (let press = 0; press < 3; press++) {
      await userEvent.keyboard("{Escape}");
      await waitFor(() => expect(screen.queryByText("Database storage")).not.toBeInTheDocument());
      expect(ring).toHaveFocus();
    }
    // Moving the focus away and back opens it again.
    await userEvent.tab({ shift: true });
    await userEvent.tab();
    expect(await screen.findByText("Database storage")).toBeInTheDocument();
  });

  it("opens a database's overview from its name and a table's grid from the table, and offers New table only to an owner", async () => {
    const calls = serve({ ...routes([owned, shared]), "GET /api/databases/db_ops/tables/orders/rows": () => json({ rows: [], nextCursor: null, total: 0 }) });
    show(<DatabasesScreen console={console_} agent="ada" database={null} table={null} row={null} />);
    const nav = within(sidebar());
    await nav.findByRole("button", { name: "Orders" });
    expect(nav.getAllByRole("button", { name: "New table" })).toHaveLength(1);
    fireEvent.click(nav.getByRole("button", { name: "Operations" }));
    await waitFor(() => expect(calls).toContain("GET /api/databases/db_ops/overview?agent=ada"));
    fireEvent.click(nav.getByRole("button", { name: "Orders" }));
    await waitFor(() => expect(calls.some((c) => c.startsWith("GET /api/databases/db_ops/tables/orders/rows?agent=ada"))).toBe(true));
  });

  it("lists only what the server returns for the active team, and reads again for another team", async () => {
    const other = database({ id: "db_other", name: "Other team data" });
    let team = "one";
    const calls = serve({ ...routes([]), "GET /api/databases": () => json({ databases: team === "one" ? [owned] : [other] }), "GET /api/databases/db_other/tables": () => json({ tables: [] }), "GET /api/databases/db_other/overview": () => json({ tables: [], totals: { tables: 0, rows: 0 } }) });
    const view = (orgId: string) => (
      <SharedContext.Provider value={{ user: null } as never}>
        <RouterContext.Provider value={{ visit: vi.fn() } as never}>
          <DatabasesScreen console={{ ...console_, orgId }} agent="ada" database={null} table={null} row={null} />
        </RouterContext.Provider>
      </SharedContext.Provider>
    );
    const { rerender } = render(view("org_one"));
    await within(sidebar()).findByRole("button", { name: "CRM" });
    expect(within(sidebar()).queryByRole("button", { name: "Other team data" })).not.toBeInTheDocument();
    team = "two";
    rerender(view("org_two"));
    await within(sidebar()).findByRole("button", { name: "Other team data" });
    expect(within(sidebar()).queryByRole("button", { name: "CRM" })).not.toBeInTheDocument();
    expect(calls.filter((c) => c === "GET /api/databases?agent=ada")).toHaveLength(2);
  });
});

describe("table rename and archive", () => {
  const open = (role: Database["role"]) => {
    let tables: Table[] = [customers, { ...customers, key: "orders", label: "Orders", position: 1 }];
    const calls = serve({
      "GET /api/databases": () => json({ databases: [database({ role })] }),
      "GET /api/databases/db_crm/tables": () => json({ tables }),
      "GET /api/databases/db_crm/overview": () => json({ tables: tables.map((t) => ({ key: t.key, label: t.label, fields: 1, rows: 0 })), totals: { tables: tables.length, rows: 0 } }),
      "GET /api/databases/db_crm/tables/customers/rows": () => json({ rows: [], next: null, total: 0, labels: {} }),
      "GET /api/databases/db_crm/candidates": () => json({ agents: [], teams: [], people: [], workspace: { id: "ws_1", name: "Acme" } }),
      "PATCH /api/databases/db_crm/tables/customers": (_url, init) => {
        const label = JSON.parse(String(init?.body)).label as string;
        tables = tables.map((t) => (t.key === "customers" ? { ...t, label, updatedAt: t.updatedAt + 1 } : t));
        return json({ table: tables[0] });
      },
      "POST /api/databases/db_crm/tables/customers/archive": () => {
        tables = tables.filter((t) => t.key !== "customers");
        return json({ table: { ...customers, archived: true } });
      },
    });
    show(<DatabasesScreen console={console_} agent="ada" database="db_crm" table="customers" row={null} />);
    return calls;
  };

  it.each(["viewer", "commenter", "editor"] as const)("hides the table menu from a %s", async (role) => {
    open(role);
    await screen.findByText("No rows");
    expect(screen.queryByRole("button", { name: "Customers table menu" })).not.toBeInTheDocument();
  });

  it("lets an owner rename the table and shows the new label everywhere", async () => {
    const calls = open("owner");
    const user = userEvent.setup();
    await screen.findByText("No rows");
    await user.click(screen.getByRole("button", { name: "Customers table menu" }));
    await user.click(await screen.findByRole("menuitem", { name: "Rename table" }));
    const label = await screen.findByLabelText("Label");
    await user.clear(label);
    await user.type(label, "Clients");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(calls).toContain("PATCH /api/databases/db_crm/tables/customers?agent=ada"));
    await waitFor(() => expect(screen.getByRole("button", { name: "Clients table menu" })).toBeInTheDocument());
    expect(screen.getAllByText("Clients").length).toBeGreaterThan(0);
    expect(screen.queryByText("Customers")).not.toBeInTheDocument();
  });

  it("lets an owner archive the table after a warning, then lands on the overview without it", async () => {
    const calls = open("owner");
    const user = userEvent.setup();
    await screen.findByText("No rows");
    await user.click(screen.getByRole("button", { name: "Customers table menu" }));
    await user.click(await screen.findByRole("menuitem", { name: "Archive table" }));
    expect(await screen.findByText(/hidden from everyone/)).toBeInTheDocument();
    expect(screen.getByText(/The data is kept/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Archive table" }));
    await waitFor(() => expect(calls).toContain("POST /api/databases/db_crm/tables/customers/archive?agent=ada"));
    await waitFor(() => expect(screen.queryByRole("button", { name: /table menu/ })).not.toBeInTheDocument());
    expect(await screen.findAllByText("Orders")).not.toHaveLength(0);
    expect(screen.queryByText("Customers")).not.toBeInTheDocument();
    expect(screen.queryByText("This table isn't available")).not.toBeInTheDocument();
  });
});

describe("schema edits ask for the version the person is looking at", () => {
  type Hold = { tables: Table[]; patches: { path: string; body: Record<string, unknown> }[] };
  const open = (hold: Hold, onPatch: (path: string, body: Record<string, unknown>) => Promise<Response>) => {
    serve({
      "GET /api/databases": () => json({ databases: [database()] }),
      "GET /api/databases/db_crm/tables": () => json({ tables: hold.tables }),
      "GET /api/databases/db_crm/overview": () => json(overview),
      "GET /api/databases/db_crm/tables/customers/rows": () => json({ rows: [], next: null, total: 0, labels: {} }),
      "GET /api/databases/db_crm/candidates": () => json({ agents: [], teams: [], people: [], workspace: { id: "ws_1", name: "Acme" } }),
      "PATCH /api/databases/db_crm/tables/customers": (url, init) => {
        const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
        hold.patches.push({ path: url.pathname, body });
        return onPatch(url.pathname, body);
      },
      "PATCH /api/databases/db_crm/tables/customers/fields/name__text": (url, init) => {
        const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
        hold.patches.push({ path: url.pathname, body });
        return onPatch(url.pathname, body);
      },
    });
    show(<DatabasesScreen console={console_} agent="ada" database="db_crm" table="customers" row={null} />);
  };
  const conflict = () => json({ error: { code: "version_conflict", message: "server text" } }, 409);
  const renameVia = async (user: ReturnType<typeof userEvent.setup>, label: string) => {
    await user.click(screen.getByRole("button", { name: /table menu$/ }));
    await user.click(await screen.findByRole("menuitem", { name: "Rename table" }));
    const input = await screen.findByLabelText("Label");
    await user.clear(input);
    await user.type(input, label);
    await user.click(screen.getByRole("button", { name: "Save" }));
  };

  it("sends the table's updatedAt with a rename, and the next rename uses the new one", async () => {
    const hold: Hold = { tables: [customers], patches: [] };
    open(hold, (_path, body) => {
      hold.tables = [{ ...hold.tables[0]!, label: String(body.label), updatedAt: Number(body.updatedAt) + 1 }];
      return json({ table: hold.tables[0] });
    });
    const user = userEvent.setup();
    await screen.findByText("No rows");
    await renameVia(user, "Clients");
    await waitFor(() => expect(screen.getByRole("button", { name: "Clients table menu" })).toBeInTheDocument());
    await renameVia(user, "Accounts");
    await waitFor(() => expect(screen.getByRole("button", { name: "Accounts table menu" })).toBeInTheDocument());
    expect(hold.patches.map((p) => p.body)).toEqual([
      { label: "Clients", updatedAt: 100 },
      { label: "Accounts", updatedAt: 101 },
    ]);
  });

  it("keeps the rename dialog and the typed label on a conflict, and Load the latest enables another try", async () => {
    const hold: Hold = { tables: [customers], patches: [] };
    open(hold, (_path, body) => {
      if (body.updatedAt !== hold.tables[0]!.updatedAt) return conflict();
      hold.tables = [{ ...hold.tables[0]!, label: String(body.label), updatedAt: hold.tables[0]!.updatedAt + 1 }];
      return json({ table: hold.tables[0] });
    });
    const user = userEvent.setup();
    await screen.findByText("No rows");
    // Someone else renames first.
    hold.tables = [{ ...customers, label: "Theirs", updatedAt: 150 }];
    await renameVia(user, "Mine");
    expect(await screen.findByText(/Someone else changed this while you were editing/)).toBeInTheDocument();
    expect(screen.getByLabelText("Label")).toHaveValue("Mine");
    await user.click(screen.getByRole("button", { name: "Load the latest" }));
    expect(await screen.findByText(/Loaded the latest/)).toBeInTheDocument();
    expect(screen.getByLabelText("Label")).toHaveValue("Mine");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Mine table menu" })).toBeInTheDocument());
    expect(hold.patches.map((p) => p.body.updatedAt)).toEqual([100, 150]);
  });

  const editField = async (user: ReturnType<typeof userEvent.setup>, label: string, column = "Name") => {
    await user.click(await screen.findByRole("button", { name: `${column} column menu` }));
    await user.click(await screen.findByRole("menuitem", { name: "Rename or edit field" }));
    const input = await screen.findByLabelText("Label (optional)");
    await user.clear(input);
    await user.type(input, label);
    await user.click(screen.getByRole("button", { name: "Save field" }));
  };

  it("sends the field's updatedAt, and a second edit uses the updatedAt of the first one's response", async () => {
    const hold: Hold = { tables: [customers], patches: [] };
    let stamp = 200;
    open(hold, (_path, body) => {
      stamp += 10;
      const field = { ...customers.fields[0]!, label: String(body.label), updatedAt: stamp };
      hold.tables = [{ ...customers, fields: [field] }];
      return json({ field, impact: { rows: 0, invalid: 0, rewrites: 0, samples: [] }, applied: true });
    });
    const user = userEvent.setup();
    await screen.findByText("No rows");
    await editField(user, "Full name");
    await waitFor(() => expect(hold.patches).toHaveLength(1));
    // Wait for the dialog to close before opening the menu again.
    await waitFor(() => expect(screen.queryByRole("button", { name: "Save field" })).not.toBeInTheDocument());
    await editField(user, "Name again", "Full name");
    await waitFor(() => expect(hold.patches).toHaveLength(2));
    expect(hold.patches[0]!.body).toMatchObject({ label: "Full name", updatedAt: 200 });
    expect(hold.patches[1]!.body).toMatchObject({ label: "Name again", updatedAt: 210 });
  });

  it("keeps the field dialog and the typed label on a conflict, then retries with the loaded updatedAt", async () => {
    const hold: Hold = { tables: [customers], patches: [] };
    open(hold, (_path, body) => {
      if (body.updatedAt !== hold.tables[0]!.fields[0]!.updatedAt) return conflict();
      const field = { ...customers.fields[0]!, label: String(body.label), updatedAt: 999 };
      hold.tables = [{ ...customers, fields: [field] }];
      return json({ field, impact: { rows: 0, invalid: 0, rewrites: 0, samples: [] }, applied: true });
    });
    const user = userEvent.setup();
    await screen.findByText("No rows");
    hold.tables = [{ ...customers, fields: [{ ...customers.fields[0]!, updatedAt: 300 }] }];
    await editField(user, "Mine");
    await user.click(await screen.findByRole("button", { name: "Load the latest" }));
    expect(await screen.findByText(/Loaded the latest/)).toBeInTheDocument();
    expect(screen.getByLabelText("Label (optional)")).toHaveValue("Mine");
    await user.click(screen.getByRole("button", { name: "Save field" }));
    await waitFor(() => expect(hold.patches).toHaveLength(2));
    expect(hold.patches.map((p) => p.body.updatedAt)).toEqual([200, 300]);
  });
});
