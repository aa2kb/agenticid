import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TabsScroller } from "@/components/console/tabs-scroller";

afterEach(cleanup);

describe("TabsScroller", () => {
  it("scrolls the tab that takes keyboard focus into view, so it is never left half outside the bar", () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    render(
      <TabsScroller>
        <button type="button">Domains</button>
        <button type="button">Audit</button>
      </TabsScroller>,
    );
    fireEvent.focus(screen.getByRole("button", { name: "Audit" }));
    expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest", inline: "nearest" });
  });
});
