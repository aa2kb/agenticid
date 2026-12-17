import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { installSampleItems } from "@/lib/items/sample";
import { ItemComments } from "./item-comments";

const ROW = "row/db_requests/requests/rw_delivery";

installSampleItems();

afterEach(cleanup);

// The list reloads after every change and replaces its rows, which can close a
// menu that was just opened. Open the menu again until the item can be picked.
async function pick(user: ReturnType<typeof userEvent.setup>, item: string) {
  // Sam Rivera wrote one seeded reply; the comment this test adds is the second.
  await waitFor(() =>
    expect(screen.getAllByRole("button", { name: /More actions on Sam Rivera's comment/ })).toHaveLength(2),
  );
  await waitFor(async () => {
    const buttons = screen.getAllByRole("button", { name: /More actions on Sam Rivera's comment/ });
    await user.click(buttons[buttons.length - 1]);
    await user.click(await screen.findByRole("menuitem", { name: item }, { timeout: 500 }));
  }, { timeout: 5000 });
}

describe("ItemComments", () => {
  it("shows the discussion with who wrote each comment", async () => {
    render(<ItemComments itemRef={ROW} agent="operations" />);
    expect(await screen.findByText("Comments are visible to people with access.")).toBeInTheDocument();
    expect(screen.getAllByText("Person").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Agent").length).toBeGreaterThan(0);
  });

  it("posts a comment, edits it and removes it after asking", async () => {
    const user = userEvent.setup();
    render(<ItemComments itemRef={ROW} agent="operations" />);
    const box = await screen.findByPlaceholderText("Write a comment");
    fireEvent.change(box, { target: { value: "Checked with the carrier" } });
    fireEvent.click(screen.getByRole("button", { name: "Comment" }));
    await waitFor(() => expect(screen.getByText("Checked with the carrier")).toBeInTheDocument());
    expect((await screen.findByPlaceholderText("Write a comment") as HTMLTextAreaElement).value).toBe("");

    await pick(user, "Edit");
    const edit = await screen.findByPlaceholderText("Edit your comment");
    fireEvent.change(edit, { target: { value: "Checked with the carrier today" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.getByText("Checked with the carrier today")).toBeInTheDocument());

    await pick(user, "Remove");
    expect(await screen.findByText("Remove this comment?")).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Remove" }).at(-1)!);
    await waitFor(() => expect(screen.queryByText("Checked with the carrier today")).not.toBeInTheDocument());
  });

  it("does not offer a composer when the API says the item is read only", async () => {
    const sample = window.fetch;
    window.fetch = (async () => new Response(JSON.stringify({ item: { ref: ROW, title: "Row", url: "https://x" }, comments: [], next: null, total: 0, access: { read: true, comment: false } }), { status: 200, headers: { "content-type": "application/json" } })) as typeof fetch;
    try {
      render(<ItemComments itemRef={ROW} agent="operations" />);
      expect(await screen.findByText(/You can read this discussion/)).toBeInTheDocument();
      expect(screen.queryByPlaceholderText("Write a comment")).not.toBeInTheDocument();
    } finally {
      window.fetch = sample;
    }
  });
});
