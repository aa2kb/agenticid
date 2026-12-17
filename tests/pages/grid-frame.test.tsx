import { cleanup, render, screen } from "@testing-library/react";
import { RouterContext, SharedContext } from "@void/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GridFrame, type Columns } from "@/components/console/grid-frame";
import { SettingsScreen } from "@/components/console/settings-screen";
import type { Console } from "@/lib/console/types";

vi.mock("@/lib/auth-client", async () => (await import("../support/auth-mock")).authClientMock());
vi.mock("void/client", () => ({ fetch: vi.fn() }));

type Row = { name: string; detail: string };
const columns: Columns<Row> = [
  { id: "name", header: "Name", size: 160, cell: ({ row }) => row.original.name },
  { id: "detail", header: "Detail", size: 300, cell: ({ row }) => row.original.detail },
];
const rows: Row[] = [{ name: "Ada", detail: "Opened a key" }];
const HINT = "Scroll sideways to see all columns";

/** jsdom has no layout: say how wide the scroll area's content is and how wide its box is. */
function widths(scrollWidth: number, clientWidth: number) {
  vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(scrollWidth);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(clientWidth);
}

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("GridFrame scroll hint", () => {
  it("shows the hint above the table and describes the scroll area with it while columns are cut off", () => {
    widths(640, 324);
    render(<GridFrame columns={columns} data={rows} emptyMessage="Nothing" scrollHint={HINT} />);
    const hint = screen.getByText(HINT);
    const area = screen.getByRole("group", { name: "Scrollable table" });
    expect(area).toHaveAttribute("aria-describedby", hint.id);
    expect(hint.compareDocumentPosition(screen.getByRole("table")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("leaves the hint out when everything fits, when no hint is asked for, and when there are no rows", () => {
    widths(300, 324);
    const { unmount } = render(<GridFrame columns={columns} data={rows} emptyMessage="Nothing" scrollHint={HINT} />);
    expect(screen.queryByText(HINT)).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Scrollable table" })).not.toBeInTheDocument();
    unmount();
    vi.restoreAllMocks();
    widths(640, 324);
    const second = render(<GridFrame columns={columns} data={rows} emptyMessage="Nothing" />);
    expect(screen.queryByText(HINT)).not.toBeInTheDocument();
    second.unmount();
    render(<GridFrame columns={columns} data={[]} emptyMessage="Nothing" scrollHint={HINT} />);
    expect(screen.queryByText(HINT)).not.toBeInTheDocument();
  });
});

describe("Settings audit panel", () => {
  const live: Console = { mode: "live", basePath: "/app", workspaceName: "Acme", account: { name: "Ana", email: "ana@example.com" }, agents: [] };
  const audit = [{ id: "au_1", at: Date.UTC(2026, 11, 14), action: "key.created", actor: "Ana", target: "Ada" }];

  it("carries the hint on the audit table only", () => {
    widths(640, 324);
    render(
      <SharedContext.Provider value={{ user: null } as never}>
        <RouterContext.Provider value={{ visit: vi.fn() } as never}>
          <SettingsScreen console={live} settings={{ members: null, apiKeys: null, domain: { name: "acme.agenticid.cloud", addressPattern: "x" }, audit }} openOn="audit" />
        </RouterContext.Provider>
      </SharedContext.Provider>,
    );
    expect(screen.getByText(HINT)).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /By/ })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /Target/ })).toBeInTheDocument();
  });
});
