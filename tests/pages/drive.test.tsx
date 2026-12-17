import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { RouterContext, SharedContext } from "@void/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DriveScreen } from "@/components/drive/drive-screen";
import type { Console } from "@/lib/console/types";
import type { Drive, DriveNode } from "@/lib/drive/types";
import { resetView } from "@/lib/drive/view";
import { windowStore } from "@/lib/drive/windows";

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

const at = "2026-12-08T10:00:00Z";
const drive = (over: Partial<Drive>): Drive => ({
  id: "drv_mine",
  kind: "private",
  name: "My Drive",
  role: "owner",
  owner: { id: "ag_ada", name: "Ada" },
  storage: "ready",
  createdAt: at,
  updatedAt: at,
  ...over,
});
const file = (id: string, name: string, contentType: string, over: Partial<DriveNode> = {}): DriveNode => ({
  id,
  kind: "file",
  name,
  parentId: null,
  contentType,
  size: 1200,
  createdBy: "Ada",
  createdAt: at,
  updatedAt: at,
  ...over,
});
const folder = (id: string, name: string): DriveNode => ({ ...file(id, name, ""), kind: "folder", contentType: null, size: null });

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

const listing = (items: DriveNode[]) => ({ folder: null, path: [], items, next: null });

beforeEach(() => {
  window.localStorage.clear();
  resetView();
  windowStore.reset();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("drive screen", () => {
  it("shows the agent, the locations and the files of My Drive", async () => {
    serve({
      "GET /api/drives": () => json({ drives: [drive({}), drive({ id: "drv_team", kind: "shared", name: "Roadmap", role: "viewer" })] }),
      "GET /api/drives/drv_mine/nodes": () => json(listing([folder("n1", "Plans"), file("n2", "notes.md", "text/markdown")])),
    });
    show(<DriveScreen console={console_} agent="ada" />);
    expect(await screen.findByText("notes")).toBeInTheDocument();
    expect(screen.getByText("Plans")).toBeInTheDocument();
    expect(screen.getByText("Private to Ada")).toBeInTheDocument();
    expect(screen.getAllByText("Shared Drives").length).toBeGreaterThan(0);
    expect(screen.queryByText(/Drive folders|Demo workspace/)).not.toBeInTheDocument();
  });

  it("keeps the chosen view while browsing", async () => {
    serve({
      "GET /api/drives": () => json({ drives: [drive({})] }),
      "GET /api/drives/drv_mine/nodes": () => json(listing([file("n2", "notes.md", "text/markdown")])),
    });
    show(<DriveScreen console={console_} agent="ada" />);
    await screen.findByText("notes");
    fireEvent.click(screen.getByRole("button", { name: "List view" }));
    expect(await screen.findByRole("columnheader", { name: "Modified" })).toBeInTheDocument();
    expect(window.localStorage.getItem("agenticid.drive.view")).toBe("list");
  });

  it("opens a file in a floating window that the store keeps", async () => {
    serve({
      "GET /api/drives": () => json({ drives: [drive({})] }),
      "GET /api/drives/drv_mine/nodes": () => json(listing([file("n2", "notes.md", "text/markdown")])),
      "GET /api/drives/drv_mine/files/n2/content": () => Promise.resolve(new Response("# Hello", { status: 200, headers: { "content-type": "text/markdown" } })),
    });
    const first = show(<DriveScreen console={console_} agent="ada" />);
    fireEvent.click(await screen.findByTitle("notes.md"));
    expect(await screen.findByRole("dialog", { name: /notes\.md/ })).toBeInTheDocument();
    expect(windowStore.get()).toHaveLength(1);
    act(() => windowStore.minimize(windowStore.get()[0].id));
    first.unmount();
    expect(windowStore.get()[0].mode).toBe("minimized");
  });

  it("offers Retry when the storage failed, and provisions again", async () => {
    const calls = serve({
      "GET /api/drives": () => json({ drives: [drive({ storage: "failed" })] }),
      "POST /api/drives/drv_mine/provision": () => json({ ok: true }),
    });
    show(<DriveScreen console={console_} agent="ada" />);
    fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
    await waitFor(() => expect(calls).toContain("POST /api/drives/drv_mine/provision?agent=ada"));
  });

  it("sets up a drive's storage by itself the first time it is opened, once", async () => {
    let storage: "provisioning" | "ready" = "provisioning";
    const calls = serve({
      "GET /api/drives": () => json({ drives: [drive({ storage })] }),
      "POST /api/drives/drv_mine/provision": () => {
        storage = "ready";
        return json({ ok: true });
      },
      "GET /api/drives/drv_mine/nodes": () => json(listing([file("n2", "notes.md", "text/markdown")])),
    });
    show(<DriveScreen console={console_} agent="ada" />);
    expect(await screen.findByText("notes")).toBeInTheDocument();
    expect(calls.filter((c: string) => c.startsWith("POST /api/drives/drv_mine/provision"))).toHaveLength(1);
  });

  it("does not loop when setting the storage up keeps failing", async () => {
    const calls = serve({
      "GET /api/drives": () => json({ drives: [drive({ storage: "provisioning" })] }),
      "POST /api/drives/drv_mine/provision": () => json({ error: { code: "drive_not_ready", message: "later" } }, 503),
    });
    show(<DriveScreen console={console_} agent="ada" />);
    await screen.findByText("Setting up this drive's storage");
    await waitFor(() => expect(calls.filter((c: string) => c.startsWith("POST"))).toHaveLength(1));
    await new Promise((r) => setTimeout(r, 100));
    expect(calls.filter((c: string) => c.startsWith("POST"))).toHaveLength(1);
  });

  it("says so when the files cannot load, and tries again", async () => {
    let fail = true;
    serve({
      "GET /api/drives": () => json({ drives: [drive({})] }),
      "GET /api/drives/drv_mine/nodes": () => (fail ? json({ error: { code: "storage_unavailable", message: "down" } }, 503) : json(listing([file("n2", "notes.md", "text/markdown")]))),
    });
    show(<DriveScreen console={console_} agent="ada" />);
    const again = await screen.findByRole("button", { name: "Try again" });
    fail = false;
    fireEvent.click(again);
    expect(await screen.findByText("notes")).toBeInTheDocument();
  });

  it("hides New for a viewer of a shared drive", async () => {
    serve({
      "GET /api/drives": () => json({ drives: [drive({ id: "drv_team", kind: "shared", name: "Roadmap", role: "viewer" })] }),
      "GET /api/drives/drv_mine/nodes": () => json(listing([])),
    });
    show(<DriveScreen console={console_} agent="ada" />);
    await screen.findByRole("button", { name: "Toggle folder tree" });
    expect(screen.queryByRole("button", { name: "New" })).not.toBeInTheDocument();
  });

  describe("an empty folder", () => {
    const empty = (role: Drive["role"] = "owner") =>
      serve({
        "GET /api/drives": () => json({ drives: [drive({ role })] }),
        "GET /api/drives/drv_mine/nodes": () => json(listing([])),
      });

    it("shows an Upload files button that opens the file picker, and the drag hint on a wide screen", async () => {
      empty();
      const pick = vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => undefined);
      show(<DriveScreen console={console_} agent="ada" />);
      expect(await screen.findByText("This folder is empty")).toBeInTheDocument();
      expect(screen.getByText(/Drag files anywhere in this area/)).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Upload files" }));
      expect(pick).toHaveBeenCalledTimes(1);
      expect(pick.mock.instances[0]).toHaveAttribute("type", "file");
      pick.mockRestore();
    });

    it("leaves out the drag hint on a phone but keeps the button", async () => {
      empty();
      const width = window.innerWidth;
      window.innerWidth = 390;
      try {
        show(<DriveScreen console={console_} agent="ada" />);
        expect(await screen.findByText("This folder is empty")).toBeInTheDocument();
        expect(screen.getByText(/Add files from this device/)).toBeInTheDocument();
        expect(screen.queryByText(/Drag files/)).not.toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Upload files" })).toBeInTheDocument();
      } finally {
        window.innerWidth = width;
      }
    });

    it("shows no upload to a viewer", async () => {
      empty("viewer");
      show(<DriveScreen console={console_} agent="ada" />);
      expect(await screen.findByText("This folder is empty")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Upload files" })).not.toBeInTheDocument();
      expect(screen.queryByText(/Drag files|Add files from/)).not.toBeInTheDocument();
    });
  });

  it("asks for an agent when the workspace has none", () => {
    show(<DriveScreen console={{ ...console_, agents: [] }} agent={null} />);
    expect(screen.getByText("Add an agent to use Drive")).toBeInTheDocument();
    expect(within(document.body).queryByRole("dialog")).not.toBeInTheDocument();
  });
});
