import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { TimelineEntry } from "@/lib/databases/types";
import { RowTimeline } from "./row-timeline";

const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
const comment = (n: number): TimelineEntry => ({ id: `cm_${n}`, kind: "comment", author: "ag_ada", body: `Comment ${n}`, createdAt: n, editedAt: null });
const directory = { agents: [], nameOf: (id: string | null | undefined) => id ?? "" };

/** Pages of the timeline, oldest first, as the API serves them: `next` of one page is the `cursor` of the following. */
function serve(pages: Record<string, { entries: TimelineEntry[]; next: string | null }>, counts = { all: 3, comments: 3, activity: 0 }, failSecond = { left: 0 }) {
  const asked: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL) => {
      const url = new URL(String(input), "https://app.example.com");
      asked.push(`${url.searchParams.get("filter")}|${url.searchParams.get("cursor") ?? ""}`);
      const cursor = url.searchParams.get("cursor") ?? "";
      if (cursor && failSecond.left > 0) {
        failSecond.left -= 1;
        return json({ error: { code: "error", message: "The next page could not be read" } }, 500);
      }
      const key = `${url.searchParams.get("filter")}|${cursor}`;
      return pages[key] ? json({ ...pages[key], counts }) : json({ entries: [], next: null, counts });
    }),
  );
  return asked;
}

const show = () => render(<RowTimeline agent="ada" databaseId="db_crm" table="customers" rowId="row_1" role="viewer" fields={[]} directory={directory} />);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("row timeline paging", () => {
  it("appends the next page after the first, keeps the API's counts and stops when there is no next", async () => {
    const asked = serve({ "all|": { entries: [comment(1), comment(2)], next: "c2" }, "all|c2": { entries: [comment(3)], next: null } });
    show();
    expect(await screen.findByText("Comment 1")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /All/ })).toHaveTextContent("3");
    fireEvent.click(screen.getByRole("button", { name: "Load more entries" }));
    expect(await screen.findByText("Comment 3")).toBeInTheDocument();
    // Oldest first, as the API orders them: the later page lands at the end of the list.
    expect(screen.getAllByText(/^Comment \d$/).map((e) => e.textContent)).toEqual(["Comment 1", "Comment 2", "Comment 3"]);
    expect(screen.queryByRole("button", { name: "Load more entries" })).not.toBeInTheDocument();
    expect(asked).toEqual(["all|", "all|c2"]);
  });

  it("shows no button when everything fits on one page", async () => {
    serve({ "all|": { entries: [comment(1)], next: null } });
    show();
    expect(await screen.findByText("Comment 1")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Load more/ })).not.toBeInTheDocument();
  });

  it("starts again from the first page when the filter changes", async () => {
    const asked = serve({
      "all|": { entries: [comment(1)], next: "c1" },
      "all|c1": { entries: [comment(2)], next: null },
      "comments|": { entries: [comment(7)], next: "c7" },
    });
    show();
    await screen.findByText("Comment 1");
    fireEvent.click(screen.getByRole("button", { name: "Load more entries" }));
    await screen.findByText("Comment 2");
    fireEvent.mouseDown(screen.getByRole("tab", { name: /Comments/ }));
    fireEvent.click(screen.getByRole("tab", { name: /Comments/ }));
    expect(await screen.findByText("Comment 7")).toBeInTheDocument();
    expect(screen.queryByText("Comment 1")).not.toBeInTheDocument();
    expect(screen.queryByText("Comment 2")).not.toBeInTheDocument();
    // The cursor of the old filter is never sent with the new one.
    expect(asked).toContain("comments|");
    expect(asked).not.toContain("comments|c1");
    expect(screen.getByRole("button", { name: "Load more entries" })).toBeInTheDocument();
  });

  it("shows an error with a retry when a later page fails and keeps what was loaded", async () => {
    serve({ "all|": { entries: [comment(1)], next: "c1" }, "all|c1": { entries: [comment(2)], next: null } }, { all: 2, comments: 2, activity: 0 }, { left: 1 });
    show();
    await screen.findByText("Comment 1");
    fireEvent.click(screen.getByRole("button", { name: "Load more entries" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("The next page could not be read");
    expect(screen.getByText("Comment 1")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Comment 2")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
  });
});
