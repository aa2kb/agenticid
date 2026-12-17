import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { expect, it, vi } from "vitest";
import { ItemPage } from "@/components/items/item-page";
import { SAMPLE_CONSOLE } from "@/lib/demo/data";
import { installSampleItems } from "@/lib/items/sample";

vi.mock("@/components/console/console-shell", () => ({
  ConsoleShell: ({ children }: { children: ReactNode }) => children,
}));

installSampleItems();

it("moves keyboard focus past the record actions into Comments (#258)", async () => {
  const user = userEvent.setup();
  render(<ItemPage console={SAMPLE_CONSOLE} itemRef="row/db_requests/requests/rw_delivery" agent="operations" />);
  const comments = await screen.findByRole("region", { name: "Comments" });
  const jump = screen.getByRole("link", { name: "Jump to comments" });
  expect(jump).toHaveAttribute("href", "#comments");
  jump.focus();
  await user.keyboard("{Enter}");
  expect(comments).toHaveFocus();
  await user.tab();
  expect(comments).toContainElement(document.activeElement as HTMLElement);
  expect(comments).not.toHaveFocus();
});
